// De spelmotor: apply(state, event) → { state, effects }.
// Alleen de tv draait dit. Alle tijden komen uit events (tv-klok), willekeur uit state.rng.
// Regels: docs/concept-v2/CONCEPT.md hoofdstuk 2.
import type {
  ApplyResult,
  Card,
  DrinkAction,
  DrinkKind,
  DrinkScope,
  Effect,
  GameEvent,
  GameState,
  GuessResult,
  IntentBase,
  Level,
  Objection,
  Player,
  PlayerStats,
  Reaction,
  Settings,
  Song,
  Spectator,
  StealClaim,
  StealResult,
  Turn,
} from './types';
import { REACTIONS } from './types';
import {
  BUY_COST,
  GOALS,
  DRINK_LEVELS,
  LEVELS,
  LEVEL_TOKENS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLACE_TIMES,
  PLAYER_COLORS,
  REACT_GAP_MS,
  REACT_SHOW_MS,
  SIPS,
  STARTERS,
  START_YEAR_MAX,
  START_YEAR_MIN,
  TIMES,
  addTokens,
  gapNeighbours,
  insertCard,
  isCorrectPlacement,
  neighbours,
  oldestStartIndex,
  songToCard,
  validateEditName,
} from './rules';
import { next, shuffle } from './rng';

export const DEFAULT_SETTINGS: Settings = {
  goal: 10,
  placeSeconds: 45,
  tempo: 1,
  level: 'original',
  reactions: true,
  drinking: false,
  drinkLevel: 'medium',
  starter: 'oldest',
  teams: false,
};

const TOO_LATE = 'Te laat, het venster is dicht. Je token blijft van jou.';
const newStats = (): PlayerStats => ({ correct: 0, oldestCorrect: null, closestMiss: null, steals: 0, guessesCorrect: 0, sips: 0 });
/** Tot het einde van ronde 2 mag je nog instappen (CONCEPT 2.9). */
export const LATE_JOIN_ROUNDS = 2;

export function createGame(opts: {
  code: string;
  songs: Song[];
  seed: number;
  now: number;
  settings?: Partial<Settings>;
}): GameState {
  const [deck, rng] = shuffle(opts.songs, opts.seed);
  return {
    version: 1,
    code: opts.code,
    phase: 'lobby',
    players: [],
    spectators: [],
    hostId: null,
    settings: { ...DEFAULT_SETTINGS, ...opts.settings },
    deck,
    discard: [],
    played: [],
    failedIds: [],
    startYears: [],
    skipped: [],
    turn: null,
    turnIndex: 0,
    startIndex: 0,
    round: 1,
    deadline: null,
    phaseStartedAt: opts.now,
    now: opts.now,
    rng,
    reveal: null,
    winnerId: null,
    dealInfo: null,
    notice: null,
    objection: null,
    waitProceed: false,
    cardPause: false,
    lastBuy: null,
    pausedRemaining: null,
    songsPlayed: 0,
    processedActions: [],
    paused: false,
    pausedBy: null,
    explainReady: [],
    reactions: [],
    lastReact: {},
    reclaims: [],
    drinks: [],
    turnDrinks: [],
    drinkers: { turn: [], standings: [] },
  };
}

function inferScope(d: DrinkAction): DrinkScope | undefined {
  if (d.scope || d.kind === 'bak') return d.scope;
  if (d.reason === 'Mislukte steal') return 'steal';
  if (d.reason === 'Titel/artiest fout!') return 'claim';
  if (d.reason.startsWith('Perfecte beurt')) return 'perfect';
  if (d.reason === 'Laatste plek!' || d.reason === 'Gelijke stand!') return 'standings';
  return 'place';
}

/** Oudere opgeslagen status (van vóór fase 3 / ronde 04) aanvullen met nieuwe velden. */
export function migrate(s: GameState): GameState {
  const d = createGame({ code: s.code, songs: [], seed: 1, now: s.now });
  const preR04 = !('turnDrinks' in s);
  const out = {
    ...d,
    ...s,
    settings: { ...DEFAULT_SETTINGS, ...s.settings },
    drinks: (s.drinks ?? []).map((x) => ({ ...x })),
    turnDrinks: (s.turnDrinks ?? []).map((x) => ({ ...x })),
  } as GameState;
  // Van vóór ronde 02 (drankspel alleen aan/uit) of onbekend: Medium en de oudste kaart begint.
  if (!DRINK_LEVELS.includes(out.settings.drinkLevel)) out.settings.drinkLevel = 'medium';
  if (!STARTERS.includes(out.settings.starter)) out.settings.starter = 'oldest';
  out.players = out.players.map((p) => ({ ...p, stats: { ...newStats(), ...p.stats } }));
  if (out.turn) out.turn = { ...newTurn(out.turn.playerId), ...out.turn };
  out.waitProceed = Boolean(s.waitProceed);
  // Van vóór ronde 03: een uitslag die al op het scherm stond, krijgt ook het grote kaartje.
  out.cardPause = s.cardPause ?? ((s.phase === 'reveal' && out.waitProceed) || (s.phase === 'objection' && Boolean(s.objection?.result)));
  if (out.objection && !('verdict' in out.objection)) {
    // Oud stem-bezwaar (van vóór ronde 01): omzetten naar een open host-oordeel.
    const o = out.objection as Objection;
    out.objection = {
      playerId: o.playerId,
      open: o.open,
      verdict: null,
      result: o.result,
      mode: o.mode,
      extra: o.extra ? { playerId: o.extra.playerId, verdict: null, ok: o.extra.ok ?? null } : null,
    };
    if (out.objection.open) out.deadline = null;
  }
  // Van vóór ronde 04: drinkers, scope, playerIds, claimOk en open uitdeelbeurten opschonen.
  const allIds = out.players.map((p) => p.id);
  out.drinkers = s.drinkers
    ? { turn: [...(s.drinkers.turn ?? allIds)], standings: [...(s.drinkers.standings ?? allIds)] }
    : { turn: [...allIds], standings: [...allIds] };
  for (const list of [out.drinks, out.turnDrinks]) {
    for (const x of list) {
      if (!x.scope) {
        const sc = inferScope(x);
        if (sc) x.scope = sc;
      }
      if (x.kind === 'all' && !x.playerIds) x.playerIds = [...allIds];
    }
  }
  if (out.reveal && out.reveal.claimOk === undefined && out.objection?.mode === 'earn' && out.objection.result) {
    out.reveal.claimOk = out.objection.result.ok;
  }
  if (preR04 && out.phase === 'standings') {
    // Oud spel in tussenstand weet niet meer wat er bij de onthulling viel: niet laten omdraaien.
    out.reveal = null;
  }
  if (!['reveal', 'objection', 'standings'].includes(out.phase)) {
    out.drinks = out.drinks.filter((x) => !(x.kind === 'give' && !x.targetId));
  }
  autoAssignTwoPlayerGives(out);
  return out;
}

const isIntent = (e: GameEvent): e is GameEvent & IntentBase => 'actionId' in e;

export function apply(prev: GameState, event: GameEvent): ApplyResult {
  const s: GameState = structuredClone(prev);
  const fx: Effect[] = [];
  s.now = Math.max(s.now, event.now);
  const mpBefore = matchPointIds(prev);

  if (isIntent(event)) {
    if (s.processedActions.includes(event.actionId)) return { state: prev, effects: [] };
    if (event.type === 'join') {
      handleJoin(s, event, fx);
    } else if (event.type === 'reclaim') {
      handleReclaim(s, event);
    } else {
      const p = s.players.find((x) => x.id === event.playerId);
      if (p) {
        if (p.secret !== event.secret) return { state: prev, effects: [] };
        handleIntent(s, event, p, fx);
      } else {
        const sp = s.spectators.find((x) => x.id === event.playerId);
        if (!sp || sp.secret !== event.secret) return { state: prev, effects: [] };
        handleSpectator(s, event, sp, fx);
      }
    }
    s.processedActions.push(event.actionId);
    if (s.processedActions.length > 300) s.processedActions.splice(0, s.processedActions.length - 300);
  } else {
    switch (event.type) {
      case 'tick':
        tick(s, fx);
        break;
      case 'resume':
        resume(s, fx);
        break;
      case 'songPlaying':
        if (s.phase === 'placing' && s.turn?.song?.id === event.songId) s.turn.playing = true;
        break;
      case 'songFailed':
        if (s.phase === 'placing' && s.turn?.song?.id === event.songId && !s.turn.locked && !s.paused) songFailed(s, fx);
        break;
      case 'presence':
        presence(s, event.onlineIds, fx);
        break;
      case 'tvUnderstood':
        if (s.phase === 'explain') deal(s, fx);
        break;
      case 'tvConfirmReclaim':
        confirmReclaim(s, event.requester, event.ok, fx);
        break;
      case 'systemPause':
        systemPause(s, event.on, fx);
        break;
      // Noodknoppen op de tv-pagina: zelfde als de host.
      case 'tvJudge':
        if (!s.paused) judge(s, event.ok, event.target);
        break;
      case 'tvConfirmJudge':
        if (!s.paused) confirmJudge(s, null, fx);
        break;
      case 'tvProceed':
        if (!s.paused) proceed(s, null, fx);
        break;
      case 'tvGiveSips':
        if (!s.paused) giveSips(s, null, event.drinkId, event.targetId, fx);
        break;
    }
  }

  // Emoji's verdwijnen na ±2 s.
  if (s.reactions.length) s.reactions = s.reactions.filter((r) => s.now - r.at < REACT_SHOW_MS);

  // Nieuw op match point: lage puls (na de onthulling).
  if (s.phase !== 'winner' && s.phase !== 'lobby') {
    const mpAfter = matchPointIds(s);
    if (mpAfter.some((id) => !mpBefore.includes(id)))
      fx.push({ type: 'sound', sound: 'matchpoint', delayMs: s.phase === 'reveal' || s.phase === 'objection' ? 2400 : 300 });
  }

  if (changed(prev, s)) s.version = prev.version + 1;
  else return { state: prev, effects: fx };
  return { state: s, effects: fx };
}

export function matchPointIds(s: GameState): string[] {
  if (['lobby', 'explain', 'deal'].includes(s.phase)) return [];
  return s.players.filter((p) => p.cards.length === s.settings.goal - 1).map((p) => p.id);
}

function changed(a: GameState, b: GameState): boolean {
  // `now` alleen telt niet als wijziging (anders elke tick een nieuwe versie).
  return JSON.stringify({ ...a, now: 0, version: 0 }) !== JSON.stringify({ ...b, now: 0, version: 0 });
}

const reply = (fx: Effect[], playerId: string, text: string) => fx.push({ type: 'reply', playerId, text });
const byId = (s: GameState, id: string | null | undefined) => s.players.find((p) => p.id === id);
const level = (s: GameState): Level => s.settings.level ?? 'original';
const sipsOf = (s: GameState) => SIPS[s.settings.drinkLevel] ?? SIPS.medium;
const startTokens = (s: GameState) => LEVEL_TOKENS[level(s)];

// ---------------- aanmelden, later instappen, "Ik speelde al" ----------------

function cleanMembers(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .map((x) => (typeof x === 'string' ? x.trim().slice(0, 12) : ''))
    .filter(Boolean)
    .slice(0, 3);
  return list.length ? list : undefined;
}

function handleJoin(s: GameState, e: Extract<GameEvent, { type: 'join' }>, fx: Effect[]) {
  const existing = byId(s, e.playerId);
  const maxLen = s.settings.teams ? 14 : 10;
  const members = cleanMembers(e.members);
  if (existing) {
    if (existing.secret !== e.secret || s.phase !== 'lobby') return;
    const { name, error } = validateEditName(e.name, existing.name, s.players, existing.id, maxLen);
    if (error) {
      reply(fx, e.playerId, error);
      return;
    }
    if (!validColor(s, e.color, existing.id)) {
      reply(fx, e.playerId, 'Die kleur is net gekozen. Kies een andere.');
      return;
    }
    existing.name = name;
    existing.color = e.color;
    if (Array.isArray(e.members)) {
      if (members) existing.members = members;
      else delete existing.members;
    }
    return;
  }
  const name = e.name.trim().slice(0, maxLen);
  const inLobby = s.phase === 'lobby' || s.phase === 'explain';
  if (s.spectators.some((x) => x.id === e.playerId)) return;
  if (!name) return;
  const lateOk = !inLobby && s.phase !== 'winner' && s.round <= LATE_JOIN_ROUNDS;
  if ((inLobby || lateOk) && s.players.length < MAX_PLAYERS) {
    if (!validColor(s, e.color, null)) {
      reply(fx, e.playerId, 'Die kleur is net gekozen. Kies een andere.');
      return;
    }
    const player: Player = {
      id: e.playerId,
      secret: e.secret,
      name,
      ...(members ? { members } : {}),
      color: e.color,
      cards: [],
      tokens: startTokens(s),
      online: true,
      joinedAt: e.now,
      stats: newStats(),
    };
    if (inLobby) {
      s.players.push(player);
      if (!s.hostId) s.hostId = player.id;
    } else if (!lateJoin(s, player, fx)) return;
    fx.push({ type: 'sound', sound: 'plop' });
    return;
  }
  if (inLobby) {
    reply(fx, e.playerId, 'Het spel zit vol (10 spelers).');
    return;
  }
  // Te laat of vol: toeschouwer (meegokken en reacties).
  s.spectators.push({
    id: e.playerId,
    secret: e.secret,
    name,
    color: e.color,
    online: true,
    joinedAt: e.now,
    guessesCorrect: 0,
  });
  reply(
    fx,
    e.playerId,
    s.players.length >= MAX_PLAYERS ? 'Het spel zit vol. Je kijkt mee.' : 'Instappen kon tot het einde van ronde 2. Je kijkt mee.',
  );
}

/** Late instapper: 1 startkaart, start-tokens, achteraan in het rondje. */
function lateJoin(s: GameState, p: Player, fx: Effect[]): boolean {
  const used = new Set(s.startYears);
  let idx = s.deck.findIndex((x) => x.year >= START_YEAR_MIN && x.year <= START_YEAR_MAX && !used.has(x.year));
  if (idx < 0) idx = s.deck.findIndex((x) => !used.has(x.year));
  if (idx < 0 && s.deck.length) idx = 0;
  if (idx < 0) {
    reply(fx, p.id, 'Er zijn geen kaarten meer om mee in te stappen.');
    return false;
  }
  const [song] = s.deck.splice(idx, 1);
  s.startYears.push(song.year);
  s.played.push(song);
  p.cards = [songToCard(song)];
  p.late = true;
  // Achteraan in het rondje = vlak vóór de speler die de ronde begint.
  const at = s.startIndex;
  s.players.splice(at, 0, p);
  if (s.turnIndex >= at) s.turnIndex += 1;
  s.startIndex += 1;
  s.notice = { kind: 'info', text: `${p.name} stapt in en speelt achteraan in het rondje`, until: s.now + TIMES.notice };
  return true;
}

function handleReclaim(s: GameState, e: Extract<GameEvent, { type: 'reclaim' }>) {
  if (byId(s, e.playerId)) return; // al speler
  const target = byId(s, e.target);
  if (!target) return;
  s.reclaims = s.reclaims.filter((r) => r.id !== e.playerId && s.now - r.at < 5 * 60_000);
  s.reclaims.push({ id: e.playerId, secret: e.secret, target: target.id, at: e.now });
  if (s.reclaims.length > 5) s.reclaims.shift();
}

function confirmReclaim(s: GameState, requester: string, ok: boolean, fx: Effect[]) {
  const r = s.reclaims.find((x) => x.id === requester);
  if (!r) return;
  s.reclaims = s.reclaims.filter((x) => x.id !== requester);
  const target = byId(s, r.target);
  if (!ok || !target) {
    reply(fx, requester, 'De host zei nee. Kies opnieuw, of doe mee als nieuwe speler.');
    return;
  }
  target.secret = r.secret;
  fx.push({ type: 'adopt', requesterId: requester, playerId: target.id });
  s.notice = { kind: 'info', text: `${target.name} speelt verder op een andere telefoon`, until: s.now + TIMES.notice };
}

function validColor(s: GameState, color: string, selfId: string | null): boolean {
  if (!PLAYER_COLORS.some((c) => c.hex === color)) return false;
  return !s.players.some((p) => p.color === color && p.id !== selfId);
}

function presence(s: GameState, onlineIds: string[], fx: Effect[]) {
  for (const p of s.players) p.online = onlineIds.includes(p.id);
  for (const sp of s.spectators) sp.online = onlineIds.includes(sp.id);
  if (s.paused) return;
  if (s.phase === 'stealing') maybeCloseSteal(s, fx);
  // Afwezige speler is terug: gewone beurtstart.
  if (s.phase === 'turnStart' && s.turn?.waiting && byId(s, s.turn.playerId)?.online) {
    s.turn.waiting = false;
    setPhase(s, 'turnStart', TIMES.turnStart);
    fx.push({ type: 'sound', sound: 'turn' });
  }
}

// ---------------- intenties ----------------

const HOST_ONLY = ['pause', 'skipTurn', 'flipVerdict', 'flipClaim', 'removePlayer', 'restartSong', 'stopGame', 'confirmReclaim'];

function handleSpectator(s: GameState, e: GameEvent & IntentBase, sp: Spectator, fx: Effect[]) {
  if (e.type === 'guess') guess(s, sp.id, e.slot, fx);
  else if (e.type === 'react') react(s, sp.id, e.emoji, fx);
}

function handleIntent(s: GameState, e: GameEvent & IntentBase, p: Player, fx: Effect[]) {
  const isHost = s.hostId === p.id;
  const t = s.turn;
  const isActive = t?.playerId === p.id;
  // Tijdens een pauze kan alleen de host iets (en mag de actieve speler nog schuiven).
  if (s.paused && !HOST_ONLY.includes(e.type) && !['pickSlot', 'claim', 'yearPick', 'react', 'guess'].includes(e.type)) {
    reply(fx, p.id, 'Het spel staat op pauze.');
    return;
  }
  // De afwezige actieve speler is er toch: gewone beurtstart.
  if (isActive && t?.waiting && s.phase === 'turnStart') {
    t.waiting = false;
    setPhase(s, 'turnStart', TIMES.turnStart);
  }
  switch (e.type) {
    case 'start':
      if (isHost && s.phase === 'lobby' && s.players.length >= MIN_PLAYERS) {
        s.explainReady = [];
        setPhase(s, 'explain', null);
        fx.push({ type: 'sound', sound: 'turn' });
      }
      break;
    case 'understood':
      if (s.phase !== 'explain') break;
      if (isHost) deal(s, fx);
      else if (!s.explainReady.includes(p.id)) s.explainReady.push(p.id);
      break;
    case 'settings': {
      if (!isHost || s.phase !== 'lobby') break;
      if (e.goal !== undefined && (GOALS as readonly number[]).includes(e.goal)) s.settings.goal = e.goal;
      if (e.placeSeconds !== undefined && (PLACE_TIMES as readonly number[]).includes(e.placeSeconds))
        s.settings.placeSeconds = e.placeSeconds;
      if (e.level !== undefined && (LEVELS as readonly string[]).includes(e.level)) {
        s.settings.level = e.level;
        for (const x of s.players) x.tokens = LEVEL_TOKENS[e.level];
      }
      if (typeof e.reactions === 'boolean') s.settings.reactions = e.reactions;
      if (typeof e.drinking === 'boolean') s.settings.drinking = e.drinking;
      if (e.drinkLevel !== undefined && DRINK_LEVELS.includes(e.drinkLevel)) s.settings.drinkLevel = e.drinkLevel;
      if (e.starter !== undefined && STARTERS.includes(e.starter)) s.settings.starter = e.starter;
      if (typeof e.teams === 'boolean') s.settings.teams = e.teams;
      break;
    }
    case 'giveSips':
      giveSips(s, p, e.drinkId, e.targetId, fx);
      break;
    case 'startSong':
      if (isActive && s.phase === 'turnStart') beginPlacing(s, fx);
      break;
    case 'buy':
      if (isActive) buy(s, p, fx);
      break;
    case 'pickSlot': {
      if (!isActive || s.phase !== 'placing' || !t || t.locked) break;
      if (e.slot === null || (Number.isInteger(e.slot) && e.slot >= 0 && e.slot <= p.cards.length)) {
        if (t.slot !== e.slot && e.slot !== null) fx.push({ type: 'sound', sound: 'softtick' });
        t.slot = e.slot;
      }
      break;
    }
    case 'claim':
      // Pro/Expert: claim is verplicht (schuifje staat vast aan).
      if (isActive && s.phase === 'placing' && t && !t.locked && level(s) === 'original') t.claim = Boolean(e.on);
      break;
    case 'yearPick':
      if (isActive && s.phase === 'placing' && t && !t.locked && level(s) === 'expert' && validYear(e.year)) t.yearGuess = e.year;
      break;
    case 'skip':
      if (isActive) skip(s, p, fx);
      break;
    case 'lock':
      if (!isActive) break;
      if (s.phase !== 'placing' || !t || t.locked) {
        reply(fx, p.id, 'Te laat, de tijd was om.');
        break;
      }
      if (t.slot === null) break;
      if (level(s) === 'expert' && t.yearGuess === null) {
        reply(fx, p.id, 'Kies eerst een jaar met het jaarwiel.');
        break;
      }
      lockIn(s, fx);
      break;
    case 'steal':
      steal(s, p, e.slot, e.year, fx);
      break;
    case 'pass':
      if (s.phase === 'stealing' && t && !isActive && !t.passed.includes(p.id) && !t.steals.some((x) => x.playerId === p.id)) {
        t.passed.push(p.id);
        maybeCloseSteal(s, fx);
      }
      break;
    // ---- alleen de host: titel + artiest beoordelen en doorgaan ----
    case 'judge':
      if (!isHost) notHost(s, p, fx);
      else judge(s, Boolean(e.ok), typeof e.target === 'string' ? e.target : undefined);
      break;
    case 'confirmJudge':
      if (!isHost) notHost(s, p, fx);
      else confirmJudge(s, p, fx);
      break;
    case 'proceed':
      if (!isHost) notHost(s, p, fx);
      else proceed(s, p, fx);
      break;
    case 'guess':
      if (!isActive) guess(s, p.id, e.slot, fx);
      break;
    case 'react':
      react(s, p.id, e.emoji, fx);
      break;
    case 'rematch':
      if (isHost && s.phase === 'winner') rematch(s, fx);
      break;
    case 'lobby':
      if (isHost && s.phase === 'winner') toLobby(s, fx);
      break;
    // ---- hostmenu ----
    case 'confirmReclaim':
      if (isHost) confirmReclaim(s, e.requester, Boolean(e.ok), fx);
      break;
    case 'pause':
      if (isHost) togglePause(s, fx);
      break;
    case 'skipTurn':
      if (isHost) skipTurn(s, fx);
      break;
    case 'flipVerdict':
      if (isHost) flipVerdict(s, p, fx);
      break;
    case 'flipClaim':
      if (isHost) flipClaim(s, p, fx);
      break;
    case 'removePlayer':
      if (isHost) removePlayer(s, p, e.target, fx);
      break;
    case 'restartSong':
      if (isHost && s.phase === 'placing' && t?.song && !t.locked) {
        t.playing = false;
        s.phaseStartedAt = s.now;
        fx.push({ type: 'play', song: t.song });
      }
      break;
    case 'stopGame':
      if (isHost && s.phase !== 'lobby') toLobby(s, fx);
      break;
  }
}

const validYear = (y: unknown): y is number => typeof y === 'number' && Number.isInteger(y) && y >= 1900 && y <= 2100;

// ---------------- meegokken en reacties (CONCEPT 3.5) ----------------

function guess(s: GameState, id: string, slot: number | null, fx: Effect[]) {
  const t = s.turn;
  if (!t || s.phase !== 'placing' || t.locked || t.playerId === id) {
    if (s.phase === 'stealing' || s.phase === 'reveal') reply(fx, id, 'Meegokken kan alleen tot het vastzetten.');
    return;
  }
  const active = byId(s, t.playerId);
  if (!active) return;
  if (slot === null) delete t.guesses[id];
  else if (Number.isInteger(slot) && slot >= 0 && slot <= active.cards.length) t.guesses[id] = slot;
}

function react(s: GameState, id: string, emoji: string, fx: Effect[]) {
  if (!s.settings.reactions) {
    reply(fx, id, 'Reacties staan uit.');
    return;
  }
  if (!(REACTIONS as readonly string[]).includes(emoji)) return;
  const last = s.lastReact[id];
  if (last !== undefined && s.now - last < REACT_GAP_MS) return; // max 1 per 3 s
  s.lastReact[id] = s.now;
  s.reactions.push({ id: `${id}:${s.now}`, playerId: id, emoji: emoji as Reaction, at: s.now });
  if (s.reactions.length > 20) s.reactions.shift();
}

// ---------------- verloop ----------------

function scaled(s: GameState, ms: number) {
  return Math.round(ms * (s.settings.tempo || 1));
}

function setPhase(s: GameState, phase: GameState['phase'], durationMs: number | null) {
  s.phase = phase;
  s.phaseStartedAt = s.now;
  s.deadline = durationMs === null ? null : s.now + scaled(s, durationMs);
  s.waitProceed = false;
  s.cardPause = false;
}

/** Drankspel aan en er staan slokken op het scherm (drinken, uitdelen, iedereen). */
export function hasSips(s: GameState): boolean {
  return Boolean(s.settings.drinking) && (s.drinks ?? []).some((d) => d.kind !== 'bak');
}

/** Staan er nog slokken open om uit te delen? */
export function hasOpenGives(s: GameState): boolean {
  return Boolean(s.settings.drinking) && (s.drinks ?? []).some((d) => d.kind === 'give' && !d.targetId);
}

/** Timer of wachten op Doorgaan bijwerken nadat slokken veranderden (omdraaien of weghalen). */
function syncDrinkTimer(s: GameState) {
  const canAdjust =
    (s.phase === 'reveal' && s.cardPause) ||
    (s.phase === 'objection' && !s.objection?.open) ||
    s.phase === 'standings';
  if (!canAdjust) return;
  if (hasSips(s)) {
    s.waitProceed = true;
    s.deadline = null;
    s.pausedRemaining = null;
  } else {
    s.waitProceed = false;
    const ms = s.phase === 'standings' ? TIMES.standings : TIMES.cardPause;
    if (s.paused) {
      s.pausedRemaining = scaled(s, ms);
      s.deadline = null;
    } else {
      s.deadline = s.now + scaled(s, ms);
    }
  }
}

/** Slokken? Dan wacht het scherm zonder timer op "Doorgaan" van de host. Anders de gewone timer. */
function holdOrTimer(s: GameState, phase: GameState['phase'], ms: number) {
  if (hasSips(s)) {
    setPhase(s, phase, null);
    s.waitProceed = true;
  } else setPhase(s, phase, ms);
}

/** Groot kaartje: óf 10 seconden, óf (bij slokken) wachten op "Doorgaan". Nooit allebei. */
function startCardPause(s: GameState, phase: 'reveal' | 'objection') {
  holdOrTimer(s, phase, TIMES.cardPause);
  s.cardPause = true;
}

/** Komt er na deze onthulling nog een oordeel van de host over titel + artiest? */
const needsJudge = (r: GameState['reveal']) => Boolean(r && (r.level === 'original' ? r.claim : r.pending));

function placeMs(s: GameState) {
  return s.settings.placeSeconds ? s.settings.placeSeconds * 1000 : null;
}

function tick(s: GameState, fx: Effect[]) {
  if (s.notice && s.now >= s.notice.until) s.notice = null;
  if (s.paused) return;
  if (s.phase === 'placing' && s.turn?.song && !s.turn.playing && !s.turn.locked) {
    if (s.now - s.phaseStartedAt >= TIMES.songCheck) {
      songFailed(s, fx);
      return;
    }
  }
  if (s.deadline === null || s.now < s.deadline) return;
  switch (s.phase) {
    case 'deal':
      beginTurn(s, fx);
      break;
    case 'turnStart': {
      const t = s.turn;
      const p = byId(s, t?.playerId);
      if (t?.waiting) {
        // 20 s voorbij en nog steeds weg: beurt overslaan. Tijdlijn en tokens blijven.
        s.notice = { kind: 'info', text: `${p?.name ?? 'Speler'} is er niet: beurt overgeslagen`, until: s.now + 3000 };
        endTurn(s, fx);
      } else if (t && p && !p.online) {
        t.waiting = true;
        setPhase(s, 'turnStart', TIMES.absent);
      } else beginPlacing(s, fx);
      break;
    }
    case 'placing':
      lockIn(s, fx);
      break;
    case 'stealing':
      resolve(s, fx);
      break;
    case 'reveal':
      if (s.cardPause) endTurn(s, fx);
      else afterReveal(s, fx);
      break;
    case 'objection':
      // Een open oordeel heeft geen deadline: het wacht op Bevestigen van de host.
      if (!s.objection?.open) endTurn(s, fx);
      break;
    case 'standings': {
      const w = s.players.find((x) => x.cards.length >= s.settings.goal);
      if (w) win(s, w, fx);
      else beginTurn(s, fx);
      break;
    }
  }
}

function resume(s: GameState, fx: Effect[]) {
  const hold = s.waitProceed;
  const card = s.cardPause;
  const durations: Partial<Record<GameState['phase'], number | null>> = {
    deal: dealMs(s),
    turnStart: s.turn?.waiting ? TIMES.absent : TIMES.turnStart,
    stealing: TIMES.steal,
    reveal: hold ? null : card ? TIMES.cardPause : revealMs(s),
    objection: s.objection?.open || hold ? null : TIMES.cardPause,
    standings: hold ? null : TIMES.standings,
    placing: placeMs(s),
  };
  if (!(s.phase in durations) || s.paused) return;
  const slot = s.turn?.slot ?? null;
  setPhase(s, s.phase, durations[s.phase] ?? null);
  s.waitProceed = hold; // wachten op "Doorgaan" blijft na herladen van de tv
  s.cardPause = card;
  if ((s.phase === 'placing' || s.phase === 'stealing') && s.turn?.song) {
    s.turn.playing = s.phase === 'stealing';
    s.turn.slot = slot;
    fx.push({ type: 'play', song: s.turn.song });
  }
}

const revealMs = (s: GameState) => (needsJudge(s.reveal) ? TIMES.reveal : TIMES.revealAnim);

/** Bij een loting staat het deelscherm wat langer. */
const dealMs = (s: GameState) => (s.dealInfo?.random ? TIMES.dealDraw : TIMES.deal);

function deal(s: GameState, fx: Effect[]) {
  const used = new Set<number>();
  for (const p of s.players) {
    let idx = s.deck.findIndex((x) => x.year >= START_YEAR_MIN && x.year <= START_YEAR_MAX && !used.has(x.year));
    if (idx < 0) idx = s.deck.findIndex((x) => !used.has(x.year));
    if (idx < 0) idx = 0;
    const [song] = s.deck.splice(idx, 1);
    if (!song) continue;
    used.add(song.year);
    p.cards = [songToCard(song)];
    p.tokens = startTokens(s);
    s.played.push(song);
  }
  s.startYears = [...used];
  s.skipped = [];
  const random = s.settings.starter === 'random';
  if (random) {
    // Loten met de seed van het spel: de uitkomst ligt meteen vast en blijft gelijk na herladen.
    const [r, rng] = next(s.rng);
    s.rng = rng;
    s.startIndex = Math.floor(r * s.players.length);
  } else s.startIndex = oldestStartIndex(s.players);
  s.turnIndex = s.startIndex;
  s.round = 1;
  const starter = s.players[s.startIndex];
  s.dealInfo = { playerId: starter.id, year: starter.cards[0]?.year ?? 0, ...(random ? { random } : {}) };
  s.winnerId = null;
  s.reveal = null;
  s.turn = null;
  s.objection = null;
  s.lastBuy = null;
  s.explainReady = [];
  s.drinks = [];
  s.turnDrinks = [];
  s.drinkers = { turn: [], standings: [] };
  setPhase(s, 'deal', dealMs(s));
  fx.push({ type: 'sound', sound: 'turn' });
}

export function newTurn(playerId: string): Turn {
  return {
    playerId,
    song: null,
    slot: null,
    locked: false,
    songAttempts: 0,
    playing: false,
    claim: false,
    bought: false,
    steals: [],
    passed: [],
    stealEligible: [],
    guesses: {},
    yearGuess: null,
    waiting: false,
  };
}

function beginTurn(s: GameState, fx: Effect[]) {
  const p = s.players[s.turnIndex];
  s.turn = newTurn(p.id);
  s.reveal = null;
  s.objection = null;
  s.lastBuy = null;
  s.drinks = [];
  s.turnDrinks = [];
  if (!p.online) {
    // Actieve speler offline bij zijn beurtstart: 20 s wachten (CONCEPT 2.9).
    s.turn.waiting = true;
    setPhase(s, 'turnStart', TIMES.absent);
    return;
  }
  setPhase(s, 'turnStart', TIMES.turnStart);
  fx.push({ type: 'sound', sound: 'turn' });
  // Match point: kort trommelroffeltje bij zijn beurt.
  if (p.cards.length === s.settings.goal - 1) fx.push({ type: 'sound', sound: 'drumShort', delayMs: 450 });
}

/** Pakt het volgende nummer; schudt afgelegde nummers terug als de stapel op is. */
export function drawSong(s: GameState): Song | null {
  if (s.deck.length === 0 && s.discard.length) {
    const pool = s.discard.filter((x) => !s.failedIds.includes(x.id));
    s.discard = [];
    const [shuffled, rng] = shuffle(pool, s.rng);
    s.deck = shuffled;
    s.rng = rng;
  }
  while (s.deck.length) {
    const song = s.deck.shift()!;
    if (!s.failedIds.includes(song.id)) return song;
  }
  return null;
}

/** Is er nog een nummer te trekken (eventueel na opnieuw schudden)? */
export function songAvailable(s: GameState): boolean {
  const ok = (x: Song) => !s.failedIds.includes(x.id);
  return s.deck.some(ok) || s.discard.some(ok);
}

function beginPlacing(s: GameState, fx: Effect[]) {
  if (!s.turn) return;
  s.drinks = [];
  const song = drawSong(s);
  s.turn.song = song;
  s.turn.slot = null;
  s.turn.playing = false;
  s.turn.guesses = {};
  s.turn.songAttempts += 1;
  if (level(s) !== 'original') s.turn.claim = true; // Pro/Expert: claim verplicht
  setPhase(s, 'placing', placeMs(s));
  if (song) fx.push({ type: 'play', song });
  else s.notice = { kind: 'info', text: 'De stapel is op.', until: s.now + TIMES.notice };
}

function songFailed(s: GameState, fx: Effect[]) {
  if (!s.turn?.song) return;
  s.failedIds.push(s.turn.song.id);
  s.notice = {
    kind: 'songFailed',
    text: 'Dit nummer wil niet. We pakken een ander. Niemand verliest iets.',
    until: s.now + TIMES.notice,
  };
  const keepSlot = s.turn.slot;
  const keepClaim = s.turn.claim;
  const keepYear = s.turn.yearGuess;
  beginPlacing(s, fx);
  s.turn.slot = keepSlot;
  s.turn.claim = keepClaim;
  s.turn.yearGuess = keepYear;
}

// ---------------- tokens op je eigen beurt (CONCEPT 2.6) ----------------

function buy(s: GameState, p: Player, fx: Effect[]) {
  const t = s.turn!;
  if (s.phase !== 'turnStart') {
    reply(fx, p.id, 'Kopen kan alleen bij je beurtstart, vóór de muziek.');
    return;
  }
  if (t.bought) return;
  if (p.tokens < BUY_COST) {
    reply(fx, p.id, `Kopen kost ${BUY_COST} tokens (je hebt er ${p.tokens}).`);
    return;
  }
  const song = drawSong(s);
  if (!song) {
    reply(fx, p.id, 'De stapel is op.');
    return;
  }
  p.tokens -= BUY_COST;
  const card = songToCard(song);
  p.cards = insertCard(p.cards, card);
  s.played.push(song);
  t.bought = true;
  s.lastBuy = { playerId: p.id, card };
  fx.push({ type: 'sound', sound: 'kassa' });
  if (p.cards.length >= s.settings.goal) {
    // Wie door kopen op het doel komt, wint meteen; het nummer wordt niet meer gespeeld.
    win(s, p, fx);
    return;
  }
  // Even tijd om de gekochte kaart te zien; daarna start het nummer.
  const minDeadline = s.now + scaled(s, TIMES.buyShow);
  if (s.deadline === null || s.deadline < minDeadline) s.deadline = minDeadline;
}

function skip(s: GameState, p: Player, fx: Effect[]) {
  const t = s.turn!;
  if (s.phase !== 'placing' || t.locked) {
    reply(fx, p.id, 'Overslaan kan alleen vóór het vastzetten.');
    return;
  }
  if (p.tokens < 1) {
    reply(fx, p.id, 'Overslaan kost 1 token; je hebt er geen.');
    return;
  }
  if (!songAvailable(s)) {
    reply(fx, p.id, 'Er zijn geen nummers meer om naar over te slaan.');
    return;
  }
  p.tokens -= 1;
  if (t.song) {
    s.discard.push(t.song); // niet onthuld (wel in het eindoverzicht)
    s.skipped.push(songToCard(t.song));
  }
  s.notice = { kind: 'skip', text: `${p.name} slaat dit nummer over (−1 token)`, until: s.now + 2000 };
  fx.push({ type: 'sound', sound: 'coin' });
  const claim = t.claim;
  beginPlacing(s, fx);
  t.claim = claim || level(s) !== 'original';
}

// ---------------- vastzetten en stelen (CONCEPT 2.5) ----------------

function lockIn(s: GameState, fx: Effect[]) {
  const t = s.turn;
  if (!t) return;
  t.locked = true;
  t.playing = true;
  fx.push({ type: 'sound', sound: 'lock' });
  if (!t.song) {
    endTurn(s, fx);
    return;
  }
  t.stealEligible = s.players.filter((x) => x.id !== t.playerId && x.online && x.tokens >= 1).map((x) => x.id);
  if (t.stealEligible.length === 0) {
    resolve(s, fx);
    return;
  }
  setPhase(s, 'stealing', TIMES.steal);
  fx.push({ type: 'sound', sound: 'stealOpen', delayMs: 250 });
}

function steal(s: GameState, p: Player, slot: number, year: number | undefined, fx: Effect[]) {
  const t = s.turn;
  if (!t || t.playerId === p.id) return;
  if (s.phase !== 'stealing') {
    if (['reveal', 'objection', 'turnStart', 'standings'].includes(s.phase)) reply(fx, p.id, TOO_LATE);
    return;
  }
  if (t.steals.some((x) => x.playerId === p.id) || t.passed.includes(p.id)) return; // max 1 per beurt
  if (p.tokens < 1) {
    reply(fx, p.id, 'Je hebt geen tokens om te stelen.');
    return;
  }
  const active = byId(s, t.playerId)!;
  if (!Number.isInteger(slot) || slot < 0 || slot > active.cards.length) return;
  // Original: de plek van de actieve speler is niet stelbaar. Pro/Expert wel.
  if (t.slot !== null && slot === t.slot && level(s) === 'original') {
    reply(fx, p.id, `Daar legde ${active.name} al. Kies een andere plek.`);
    return;
  }
  if (level(s) === 'expert' && !validYear(year)) {
    reply(fx, p.id, 'Kies ook een jaar met het jaarwiel.');
    return;
  }
  const taken = t.steals.find((x) => x.slot === slot);
  if (taken) {
    reply(fx, p.id, `Net bezet door ${byId(s, taken.playerId)?.name ?? 'iemand'}, kies een andere plek`);
    return;
  }
  p.tokens -= 1;
  const claim: StealClaim = { playerId: p.id, slot };
  if (level(s) === 'expert') claim.year = year;
  t.steals.push(claim);
  fx.push({ type: 'sound', sound: 'steal' });
  maybeCloseSteal(s, fx);
}

function maybeCloseSteal(s: GameState, fx: Effect[]) {
  const t = s.turn;
  if (!t || s.phase !== 'stealing') return;
  const open = t.stealEligible.filter((id) => {
    const pl = byId(s, id);
    return pl && pl.online && !t.passed.includes(id) && !t.steals.some((x) => x.playerId === id);
  });
  if (open.length === 0) resolve(s, fx);
}

/** Pure uitkomst van een beurt met steals in Original (exporteerd voor tests). */
export function resolveSteals(
  years: number[],
  activeSlot: number | null,
  year: number,
  steals: { playerId: string; slot: number }[],
): { activeCorrect: boolean; results: StealResult[]; winner: string | null } {
  const activeCorrect = isCorrectPlacement(years, activeSlot, year);
  let winner: string | null = null;
  const results: StealResult[] = steals.map((st) => {
    const correct = isCorrectPlacement(years, st.slot, year);
    if (activeCorrect || !correct) return { ...st, correct, outcome: 'lost' as const };
    if (!winner) {
      winner = st.playerId;
      return { ...st, correct, outcome: 'won' as const };
    }
    return { ...st, correct, outcome: 'refund' as const };
  });
  return { activeCorrect, results, winner };
}

/** Meegokkers: wie lag goed? (exporteerd voor tests) */
export function scoreGuesses(years: number[], year: number, guesses: Record<string, number>): GuessResult[] {
  return Object.entries(guesses).map(([playerId, slot]) => ({ playerId, slot, correct: isCorrectPlacement(years, slot, year) }));
}

function recordGuesses(s: GameState, results: GuessResult[]) {
  for (const g of results) {
    if (!g.correct) continue;
    const p = byId(s, g.playerId);
    if (p) p.stats.guessesCorrect += 1;
    const sp = s.spectators.find((x) => x.id === g.playerId);
    if (sp) sp.guessesCorrect += 1;
  }
}

function noteMiss(p: Player, years: number[], slot: number | null, year: number) {
  if (slot === null) return;
  const [l, r] = gapNeighbours(years, slot);
  const diff = l !== null && year < l ? l - year : r !== null && year > r ? year - r : 0;
  if (diff > 0 && (p.stats.closestMiss === null || diff < p.stats.closestMiss)) p.stats.closestMiss = diff;
}

function noteOldest(p: Player, year: number) {
  if (p.stats.oldestCorrect === null || year < p.stats.oldestCorrect) p.stats.oldestCorrect = year;
}

function resolve(s: GameState, fx: Effect[]) {
  const t = s.turn;
  if (!t) return;
  t.locked = true;
  const p = byId(s, t.playerId)!;
  const song = t.song;
  if (!song) {
    endTurn(s, fx);
    return;
  }
  const years = p.cards.map((c) => c.year);
  const guesses = scoreGuesses(years, song.year, t.guesses);
  recordGuesses(s, guesses);
  if (level(s) !== 'original') {
    resolvePro(s, t, p, song, years, guesses, fx);
    return;
  }
  const { activeCorrect, results, winner } = resolveSteals(years, t.slot, song.year, t.steals);
  const between = neighbours(years, song.year);
  const card = songToCard(song);
  if (activeCorrect && t.slot !== null) {
    p.cards = [...p.cards.slice(0, t.slot), card, ...p.cards.slice(t.slot)];
    s.played.push(song);
    p.stats.correct += 1;
    noteOldest(p, song.year);
  } else {
    noteMiss(p, years, t.slot, song.year);
    const w = winner ? byId(s, winner) : null;
    if (w) {
      w.cards = insertCard(w.cards, card);
      w.stats.steals += 1;
      noteOldest(w, song.year);
      s.played.push(song);
    } else {
      s.discard.push(song);
    }
  }
  for (const r of results) if (r.outcome === 'refund') refund(s, r.playerId);
  s.songsPlayed += 1;
  s.reveal = {
    playerId: p.id,
    song,
    slot: t.slot,
    correct: activeCorrect,
    placeCorrect: activeCorrect,
    yearGuess: null,
    yearCorrect: null,
    pending: false,
    candidate: null,
    level: 'original',
    between,
    cardsAfter: p.cards.length,
    steals: results,
    stolenBy: winner,
    claim: t.claim,
    flipped: false,
    guesses,
  };
  applyRevealDrinks(s, fx, 2100);
  revealFx(s, fx, activeCorrect ? 'good' : winner ? 'kassa' : 'bad');
}

/** Onthullings-effecten: muziek zachter, trommelroffel 1,2 s, flip, dan de uitslag. */
function revealFx(s: GameState, fx: Effect[], result: 'good' | 'bad' | 'kassa' | null) {
  setPhase(s, 'reveal', revealMs(s));
  fx.push({ type: 'volume', level: 0.3 });
  fx.push({ type: 'sound', sound: 'drum' });
  fx.push({ type: 'sound', sound: 'swish', delayMs: 1200 });
  if (result) fx.push({ type: 'sound', sound: result, delayMs: 1900 });
}

/**
 * Pro/Expert (CONCEPT 2.8): kaart houden of stelen = goede plek + titel/artiest (+ exact jaar).
 * Titel + artiest beslist het bezwaar; tot dan is de uitslag "pending".
 */
function resolvePro(s: GameState, t: Turn, p: Player, song: Song, years: number[], guesses: GuessResult[], fx: Effect[]) {
  const expert = level(s) === 'expert';
  const placeCorrect = isCorrectPlacement(years, t.slot, song.year);
  const yearCorrect = expert ? t.yearGuess === song.year : null;
  const activeOk = placeCorrect && (yearCorrect ?? true);
  let candidate: string | null = null;
  const steals: StealResult[] = t.steals.map((st) => {
    const correct = isCorrectPlacement(years, st.slot, song.year) && (!expert || st.year === song.year);
    if (correct && !candidate) {
      candidate = st.playerId;
      return { ...st, correct, outcome: 'won' as const };
    }
    return { ...st, correct, outcome: correct ? ('refund' as const) : ('lost' as const) };
  });
  if (!placeCorrect) noteMiss(p, years, t.slot, song.year);
  s.songsPlayed += 1;
  const pending = activeOk || candidate !== null;
  s.reveal = {
    playerId: p.id,
    song,
    slot: t.slot,
    correct: false,
    placeCorrect,
    yearGuess: t.yearGuess,
    yearCorrect,
    pending,
    candidate,
    level: level(s),
    between: neighbours(years, song.year),
    cardsAfter: p.cards.length,
    steals,
    stolenBy: null,
    claim: true,
    flipped: false,
    guesses,
  };
  if (!pending) {
    // Niemand kan de kaart nog krijgen: afleggen, steel-tokens weg.
    s.discard.push(song);
    for (const st of steals) st.outcome = 'lost';
    applyRevealDrinks(s, fx, 2100);
    revealFx(s, fx, 'bad');
    return;
  }
  s.drinks = [];
  revealFx(s, fx, null);
}

// ---------------- titel + artiest: oordeel van de host (ronde 01, vervangt CONCEPT 2.7-stemmen) ----------------

function openObjection(s: GameState, playerId: string, mode: Objection['mode'], extraId: string | null) {
  s.objection = {
    playerId,
    open: true,
    verdict: null,
    result: null,
    mode,
    extra: extraId ? { playerId: extraId, verdict: null, ok: null } : null,
  };
  // Geen timer: het scherm wacht tot de host Goed/Fout kiest en bevestigt.
  setPhase(s, 'objection', null);
}

function afterReveal(s: GameState, fx: Effect[]) {
  fx.push({ type: 'volume', level: 1 });
  const r = s.reveal;
  if (r && r.level !== 'original' && r.pending) {
    // Twee rijen als de actieve speler goed lag én er een goede steler is (CONCEPT 2.8).
    const activeOk = r.placeCorrect && (r.yearCorrect ?? true);
    openObjection(s, activeOk ? r.playerId : r.candidate!, 'keep', activeOk && r.candidate ? r.candidate : null);
    return;
  }
  if (r?.level === 'original' && r.claim) {
    openObjection(s, r.playerId, 'earn', null);
    return;
  }
  startCardPause(s, 'reveal');
}

function notHost(s: GameState, p: Player, fx: Effect[]) {
  const host = byId(s, s.hostId);
  reply(fx, p.id, `Dat beslist ${host?.name ?? 'de host'} (de host).`);
}

/** Host kiest Goed of Fout (mag wisselen tot Bevestigen). */
function judge(s: GameState, ok: boolean, target: string | undefined) {
  const o = s.objection;
  if (!o || s.phase !== 'objection' || !o.open) return;
  if (o.extra && target === o.extra.playerId) o.extra.verdict = ok;
  else if (!target || target === o.playerId) o.verdict = ok;
}

/** Host bevestigt het oordeel; pas dan telt het. */
function confirmJudge(s: GameState, host: Player | null, fx: Effect[]) {
  const o = s.objection;
  if (!o || s.phase !== 'objection' || !o.open) return;
  if (o.verdict === null || (o.extra && o.extra.verdict === null)) {
    if (host) reply(fx, host.id, 'Kies eerst Goed of Fout.');
    return;
  }
  closeObjection(s, fx);
}

/** Host tikt "Doorgaan": verder naar de volgende beurt of de volgende ronde. Mag ook tijdens de 10 seconden. */
function proceed(s: GameState, host: Player | null, fx: Effect[]) {
  if (!s.waitProceed && !s.cardPause) return;
  if (hasOpenGives(s)) return;
  if (s.phase === 'standings') {
    const w = s.players.find((x) => x.cards.length >= s.settings.goal);
    if (w) win(s, w, fx);
    else beginTurn(s, fx);
  } else if (s.phase === 'reveal' || (s.phase === 'objection' && !s.objection?.open)) {
    endTurn(s, fx);
  } else return;
  if (host) fx.push({ type: 'sound', sound: 'softtick' });
}

function closeObjection(s: GameState, fx: Effect[]) {
  const o = s.objection!;
  const ok = Boolean(o.verdict);
  o.open = false;
  if (o.mode === 'keep') {
    if (o.extra) o.extra.ok = Boolean(o.extra.verdict);
    o.result = { ok, awarded: false, maxed: false };
    settlePro(s, fx);
    startCardPause(s, 'objection');
    return;
  }
  const p = byId(s, o.playerId);
  let awarded = false;
  let maxed = false;
  if (ok && p) {
    if (p.tokens >= 5) maxed = true;
    else {
      p.tokens = addTokens(p.tokens, 1);
      awarded = true;
      fx.push({ type: 'sound', sound: 'coin' });
    }
  }
  o.result = { ok, awarded, maxed };
  if (s.reveal) s.reveal.claimOk = ok;
  if (s.settings.drinking && p) {
    // De slokken van de onthulling blijven staan; het oordeel komt erbij.
    s.drinks = s.drinks ?? [];
    if (ok && s.reveal?.correct) {
      addDrink(s, 'give', p.id, sipsOf(s).perfect, 'Perfecte beurt! Deel uit', 'perfect');
      fx.push({ type: 'sound', sound: 'cheers', delayMs: 250 });
    } else if (!ok) {
      addDrink(s, 'drink', p.id, sipsOf(s).claimWrong, 'Titel/artiest fout!', 'claim');
      fx.push({ type: 'sound', sound: 'cheers', delayMs: 250 });
    }
  }
  startCardPause(s, 'objection');
}

/** Pro/Expert: de host heeft bevestigd; nu pas gaat de kaart naar iemand (of weg). */
function settlePro(s: GameState, fx: Effect[]) {
  const o = s.objection!;
  const r = s.reveal!;
  const p = byId(s, r.playerId);
  const song = r.song;
  const card: Card = songToCard(song);
  const activeOk = r.placeCorrect && (r.yearCorrect ?? true);
  const activeApproved = activeOk && o.playerId === r.playerId && Boolean(o.result?.ok);
  const candId = r.candidate;
  const candApproved = candId
    ? o.extra?.playerId === candId
      ? Boolean(o.extra.ok)
      : o.playerId === candId && Boolean(o.result?.ok)
    : false;
  r.pending = false;
  if (activeApproved && p && r.slot !== null) {
    p.cards = [...p.cards.slice(0, r.slot), card, ...p.cards.slice(r.slot)];
    s.played.push(song);
    p.stats.correct += 1;
    noteOldest(p, song.year);
    r.correct = true;
    // Actieve speler goed: alle stelers verliezen hun token.
    for (const st of r.steals) st.outcome = 'lost';
    fx.push({ type: 'sound', sound: 'good' });
  } else if (candId && candApproved) {
    const w = byId(s, candId);
    if (w) {
      w.cards = insertCard(w.cards, card);
      w.stats.steals += 1;
      noteOldest(w, song.year);
      w.tokens = addTokens(w.tokens, 1); // gelukte steal kost geen token
      s.played.push(song);
      r.stolenBy = w.id;
    } else s.discard.push(song);
    for (const st of r.steals) if (st.playerId !== candId && st.outcome === 'refund') refund(s, st.playerId);
    fx.push({ type: 'sound', sound: 'kassa' });
  } else {
    s.discard.push(song);
    for (const st of r.steals) {
      if (st.playerId === candId) st.outcome = 'lost';
      else if (st.outcome === 'refund') refund(s, st.playerId);
    }
    fx.push({ type: 'sound', sound: 'bad' });
  }
  if (p) r.cardsAfter = p.cards.length;
  applyRevealDrinks(s, fx, 250);
}

function refund(s: GameState, id: string) {
  const pl = byId(s, id);
  if (pl) pl.tokens = addTokens(pl.tokens, 1);
}

// ---------------- einde van een beurt ----------------

function win(s: GameState, p: Player, fx: Effect[]) {
  s.winnerId = p.id;
  s.turn = null;
  s.objection = null;
  s.drinks = [];
  s.turnDrinks = [];
  s.drinkers = { turn: [], standings: [] };
  if (s.settings.drinking && s.players.length >= 2) {
    const others = s.players.filter((x) => x.id !== p.id);
    const minCards = Math.min(...others.map((x) => x.cards.length));
    const lowCards = others.filter((x) => x.cards.length === minCards);
    const minTokens = Math.min(...lowCards.map((x) => x.tokens));
    for (const loser of lowCards.filter((x) => x.tokens === minTokens)) {
      addDrink(s, 'bak', loser.id, 0, 'BAK TREKKEN!');
    }
  }
  setPhase(s, 'winner', null);
  fx.push({ type: 'stop' });
  fx.push({ type: 'sound', sound: 'fanfare' });
}

function endTurn(s: GameState, fx: Effect[]) {
  // Muziek 2 s uitfaden aan het eind van een beurt.
  fx.push({ type: 'fade', ms: 2000 });
  // Actieve speler, steler of koper: wie het doel haalt, wint.
  const w = s.players.find((x) => x.cards.length >= s.settings.goal);
  if (w) {
    win(s, w, fx);
    return;
  }
  if (s.players.length === 0) return;
  s.turnIndex = (s.turnIndex + 1) % s.players.length;
  s.objection = null;
  if (s.turnIndex === s.startIndex) {
    s.round += 1;
    s.turn = null;
    s.turnDrinks = (s.drinks ?? []).filter((d) => d.kind !== 'bak');
    s.drinks = [];
    s.drinkers.standings = s.players.map((x) => x.id);
    applyStandingsDrinks(s, fx);
    holdOrTimer(s, 'standings', TIMES.standings);
  } else {
    beginTurn(s, fx);
  }
}

// ---------------- drankspel ----------------

function autoAssignTwoPlayerGives(s: GameState) {
  if (!s.settings.drinking || s.players.length !== 2) return;
  for (const d of s.drinks ?? []) {
    if (d.kind === 'give' && !d.targetId && d.playerId) {
      const other = s.players.find((p) => p.id !== d.playerId);
      if (other) {
        d.targetId = other.id;
        other.stats.sips = (other.stats.sips ?? 0) + d.sips;
        if (d.scope === 'perfect' && s.reveal) s.reveal.perfectTo = other.id;
      }
    }
  }
}

function addDrink(
  s: GameState,
  kind: DrinkKind,
  playerId: string | null,
  sips: number,
  reason: string,
  scope?: DrinkScope,
  opts?: { targetId?: string | null; playerIds?: string[] },
): DrinkAction {
  const playerIds = kind === 'all' ? (opts?.playerIds ?? s.players.map((p) => p.id)) : undefined;
  let targetId: string | null | undefined;
  if (kind === 'give') {
    const preset = opts?.targetId && opts.targetId !== playerId && byId(s, opts.targetId) ? opts.targetId : null;
    if (preset) targetId = preset;
    else if (s.players.length === 2 && playerId) targetId = s.players.find((p) => p.id !== playerId)?.id ?? null;
    else targetId = null;
  }
  const d: DrinkAction = {
    id: `d:${s.version}:${s.drinks.length}`,
    kind,
    playerId,
    sips,
    reason,
    ...(kind === 'give' ? { targetId: targetId ?? null } : {}),
    ...(scope ? { scope } : {}),
    ...(playerIds ? { playerIds } : {}),
  };
  s.drinks.push(d);
  if (kind === 'drink' && playerId) {
    const pl = byId(s, playerId);
    if (pl) pl.stats.sips = (pl.stats.sips ?? 0) + sips;
  } else if (kind === 'all' && playerIds) {
    for (const id of playerIds) {
      const pl = byId(s, id);
      if (pl) pl.stats.sips = (pl.stats.sips ?? 0) + sips;
    }
  } else if (kind === 'give' && targetId) {
    const target = byId(s, targetId);
    if (target) target.stats.sips = (target.stats.sips ?? 0) + sips;
    if (scope === 'perfect' && s.reveal) s.reveal.perfectTo = targetId;
  }
  return d;
}

function applyRevealDrinks(s: GameState, fx: Effect[], delayMs: number) {
  s.drinks = [];
  s.drinkers.turn = s.players.map((p) => p.id);
  if (!s.settings.drinking || !s.reveal) return;
  const r = s.reveal;
  const n = sipsOf(s);
  if (!r.correct) {
    if (r.stolenBy) {
      addDrink(s, 'drink', r.playerId, n.stolen, 'Mis & gestolen!', 'place');
      addDrink(s, 'give', r.stolenBy, n.thiefGives, 'Gestolen! Deel uit', 'place');
    } else {
      addDrink(s, 'drink', r.playerId, n.miss, 'Mis!', 'place');
      addDrink(s, 'all', null, n.nobody, 'Niemand goed!', 'place', { playerIds: [...s.drinkers.turn] });
    }
  } else if (r.level !== 'original') {
    addDrink(s, 'give', r.playerId, n.perfect, 'Perfecte beurt! Deel uit', 'perfect');
  }
  for (const st of r.steals) {
    if (st.outcome === 'lost' && byId(s, st.playerId)) addDrink(s, 'drink', st.playerId, n.failedSteal, 'Mislukte steal', 'steal');
  }
  if (s.drinks.length > 0) fx.push({ type: 'sound', sound: 'cheers', delayMs });
}

function applyStandingsDrinks(s: GameState, fx: Effect[]) {
  if (!s.settings.drinking) return;
  const eligible = s.drinkers.standings
    .map((id) => byId(s, id))
    .filter((p): p is Player => Boolean(p));
  if (eligible.length < 2) return;
  const minCards = Math.min(...eligible.map((x) => x.cards.length));
  const lowCards = eligible.filter((x) => x.cards.length === minCards);
  const minTokens = Math.min(...lowCards.map((x) => x.tokens));
  const last = lowCards.filter((x) => x.tokens === minTokens);
  if (last.length === eligible.length) {
    addDrink(s, 'all', null, sipsOf(s).tie, 'Gelijke stand!', 'standings', { playerIds: eligible.map((p) => p.id) });
  } else {
    for (const pl of last) addDrink(s, 'drink', pl.id, sipsOf(s).last, 'Laatste plek!', 'standings');
  }
  fx.push({ type: 'sound', sound: 'cheers', delayMs: 300 });
}

function revertDrinks(s: GameState, scopes: DrinkScope[]) {
  const drop = (d: DrinkAction) => Boolean(d.scope && scopes.includes(d.scope));
  const removed = [...(s.drinks ?? []).filter(drop), ...(s.turnDrinks ?? []).filter(drop)];
  s.drinks = (s.drinks ?? []).filter((d) => !drop(d));
  s.turnDrinks = (s.turnDrinks ?? []).filter((d) => !drop(d));
  for (const d of removed) {
    if (d.kind === 'drink' && d.playerId) {
      const pl = byId(s, d.playerId);
      if (pl) pl.stats.sips = Math.max(0, (pl.stats.sips ?? 0) - d.sips);
    } else if (d.kind === 'all') {
      for (const id of d.playerIds ?? s.players.map((p) => p.id)) {
        const pl = byId(s, id);
        if (pl) pl.stats.sips = Math.max(0, (pl.stats.sips ?? 0) - d.sips);
      }
    } else if (d.kind === 'give' && d.targetId) {
      const target = byId(s, d.targetId);
      if (target) target.stats.sips = Math.max(0, (target.stats.sips ?? 0) - d.sips);
    }
  }
}

function giveSips(s: GameState, actor: Player | null, drinkId: string, targetId: string, fx: Effect[]) {
  if (!s.settings.drinking) return;
  const d = (s.drinks ?? []).find((x) => x.id === drinkId && x.kind === 'give' && !x.targetId);
  if (!d || !d.playerId) return;
  // Wie mag tikken: de uitdeler zelf, de host, of de tv-noodknop (actor === null).
  if (actor !== null && actor.id !== d.playerId && actor.id !== s.hostId) return;
  const target = byId(s, targetId);
  if (!target || target.id === d.playerId) return;
  d.targetId = target.id;
  target.stats.sips = (target.stats.sips ?? 0) + d.sips;
  if (d.scope === 'perfect' && s.reveal) s.reveal.perfectTo = target.id;
  const giver = byId(s, d.playerId);
  const teamNote = s.settings.teams ? ' (heel het team!)' : '';
  s.notice = {
    kind: 'drink',
    text: `🍺 ${giver?.name ?? 'Speler'} geeft ${d.sips} ${d.sips === 1 ? 'slok' : 'slokken'} aan ${target.name}${teamNote}`,
    until: s.now + 4500,
  };
  fx.push({ type: 'sound', sound: 'cheers' });
}

// ---------------- hostmenu ----------------

function pauseNow(s: GameState, by: 'host' | 'system', fx: Effect[]) {
  s.paused = true;
  s.pausedBy = by;
  s.pausedRemaining = s.deadline === null ? null : Math.max(0, s.deadline - s.now);
  s.deadline = null;
  fx.push({ type: 'stop' });
}

function unpauseNow(s: GameState, fx: Effect[]) {
  s.paused = false;
  s.pausedBy = null;
  s.deadline = s.pausedRemaining === null ? null : s.now + s.pausedRemaining;
  s.pausedRemaining = null;
  if ((s.phase === 'placing' || s.phase === 'stealing') && s.turn?.song) {
    s.phaseStartedAt = s.now;
    if (s.phase === 'placing') s.turn.playing = false;
    fx.push({ type: 'play', song: s.turn.song });
  }
}

function togglePause(s: GameState, fx: Effect[]) {
  if (['lobby', 'explain', 'winner'].includes(s.phase)) return;
  if (!s.paused) pauseNow(s, 'host', fx);
  else unpauseNow(s, fx);
}

/** Spotify weg: de tv pauzeert zelf; terug: alleen hervatten als de tv zelf pauzeerde. */
function systemPause(s: GameState, on: boolean, fx: Effect[]) {
  if (['lobby', 'explain', 'winner'].includes(s.phase)) return;
  if (on && !s.paused) pauseNow(s, 'system', fx);
  else if (!on && s.paused && s.pausedBy === 'system') unpauseNow(s, fx);
}

function refundSteals(s: GameState) {
  for (const st of s.turn?.steals ?? []) refund(s, st.playerId);
}

function skipTurn(s: GameState, fx: Effect[]) {
  if (!['turnStart', 'placing', 'stealing'].includes(s.phase) || !s.turn) return;
  const p = byId(s, s.turn.playerId);
  refundSteals(s);
  if (s.turn.song) s.discard.push(s.turn.song);
  s.notice = { kind: 'info', text: `Beurt van ${p?.name ?? 'speler'} overgeslagen`, until: s.now + 3000 };
  if (s.paused) {
    s.paused = false;
    s.pausedBy = null;
    s.pausedRemaining = null;
  }
  endTurn(s, fx);
}

/** Plaatsing omdraaien (verkeerd jaartal e.d.), alleen als er niets gestolen is; tot de volgende beurt. */
function flipVerdict(s: GameState, host: Player, fx: Effect[]) {
  const r = s.reveal;
  if (!r || !['reveal', 'objection', 'standings'].includes(s.phase) || r.pending) {
    reply(fx, host.id, 'Omdraaien kan alleen direct na een onthulling.');
    return;
  }
  if (r.stolenBy || r.steals.some((x) => x.outcome === 'refund')) {
    reply(fx, host.id, 'Omdraaien kan niet als er gestolen is.');
    return;
  }
  const p = byId(s, r.playerId);
  if (!p) return;
  if (r.correct) {
    p.cards = p.cards.filter((c) => c.songId !== r.song.id);
    s.played = s.played.filter((x) => x.id !== r.song.id);
    s.discard.push(r.song);
  } else {
    p.cards = insertCard(p.cards, songToCard(r.song));
    s.discard = s.discard.filter((x) => x.id !== r.song.id);
    s.played.push(r.song);
  }
  r.correct = !r.correct;
  r.flipped = !r.flipped;
  r.cardsAfter = p.cards.length;

  // Oude straffen exact terugdraaien en nieuwe berekenen (ronde 04, C2/C3).
  if (s.settings.drinking) {
    const inStandings = s.phase === 'standings';
    revertDrinks(s, inStandings ? ['place', 'perfect', 'standings'] : ['place', 'perfect']);
    const n = sipsOf(s);
    if (!r.correct) {
      addDrink(s, 'drink', r.playerId, n.miss, 'Mis!', 'place');
      const turnIds = s.drinkers.turn.filter((id) => Boolean(byId(s, id)));
      if (turnIds.length > 0) addDrink(s, 'all', null, n.nobody, 'Niemand goed!', 'place', { playerIds: turnIds });
    } else if (r.level !== 'original' || r.claimOk === true) {
      addDrink(s, 'give', r.playerId, n.perfect, 'Perfecte beurt! Deel uit', 'perfect', { targetId: r.perfectTo });
    }
    if (inStandings && !s.players.some((x) => x.cards.length >= s.settings.goal)) {
      applyStandingsDrinks(s, fx);
    }
    syncDrinkTimer(s);
  }

  s.notice = { kind: 'info', text: `De host draaide de uitslag om: ${r.correct ? 'GOED' : 'MIS'}`, until: s.now + 3000 };
}

function flipClaim(s: GameState, host: Player, fx: Effect[]) {
  const o = s.objection;
  if (!o?.result || s.phase !== 'objection' || o.mode !== 'earn') {
    reply(fx, host.id, 'Er is nu geen titel + artiest om om te draaien.');
    return;
  }
  const p = byId(s, o.playerId);
  if (!p) return;
  if (o.result.ok) {
    if (o.result.awarded) p.tokens = addTokens(p.tokens, -1);
    o.result = { ok: false, awarded: false, maxed: false };
  } else {
    const maxed = p.tokens >= 5;
    if (!maxed) p.tokens = addTokens(p.tokens, 1);
    o.result = { ok: true, awarded: !maxed, maxed };
  }
  if (s.reveal) s.reveal.claimOk = o.result.ok;

  if (s.settings.drinking) {
    revertDrinks(s, ['claim', 'perfect']);
    const n = sipsOf(s);
    if (!o.result.ok) {
      addDrink(s, 'drink', p.id, n.claimWrong, 'Titel/artiest fout!', 'claim');
    } else if (s.reveal?.correct) {
      addDrink(s, 'give', p.id, n.perfect, 'Perfecte beurt! Deel uit', 'perfect', { targetId: s.reveal.perfectTo });
    }
    syncDrinkTimer(s);
  } else if (!s.waitProceed) {
    s.deadline = s.now + scaled(s, TIMES.cardPause);
  }
}

function removePlayer(s: GameState, host: Player, target: string, fx: Effect[]) {
  if (target === host.id) return;
  const idx = s.players.findIndex((x) => x.id === target);
  if (idx < 0) {
    s.spectators = s.spectators.filter((x) => x.id !== target);
    return;
  }
  const t = s.turn;
  const activeInReveal = t?.playerId === target && ['reveal', 'objection'].includes(s.phase);
  if (activeInReveal && !s.cardPause) {
    reply(fx, host.id, 'Even wachten tot deze beurt klaar is.');
    return;
  }
  const activeCardPause = activeInReveal && s.cardPause;
  if (activeCardPause && s.settings.drinking && s.drinks.some((d) => d.kind === 'give' && !d.targetId && d.playerId !== target)) {
    // Weghalen gaat meteen door naar de volgende beurt; de open slokken van een ander mogen dan niet wegvallen.
    reply(fx, host.id, 'Deel eerst de slokken uit. Daarna kan deze speler eruit.');
    return;
  }
  const wasLastOfRound = activeCardPause && (s.turnIndex + 1) % s.players.length === s.startIndex;
  if (t?.playerId === target && ['turnStart', 'placing', 'stealing'].includes(s.phase)) {
    skipTurn(s, fx); // zet turnIndex al op de volgende speler
  }
  // Uit lopende steal/bezwaar/meegokken halen
  if (s.turn) {
    s.turn.steals = s.turn.steals.filter((x) => x.playerId !== target);
    s.turn.stealEligible = s.turn.stealEligible.filter((x) => x !== target);
    delete s.turn.guesses[target];
  }
  // Openstaande uitdeelbeurt en de slokken van de weggehaalde speler zelf verdwijnen uit beeld.
  s.drinks = (s.drinks ?? []).filter(
    (d) => !(d.targetId === target || (d.playerId === target && (d.kind === 'drink' || !d.targetId))),
  );
  s.reclaims = s.reclaims.filter((r) => r.target !== target);
  const name = s.players[idx].name;
  s.players.splice(idx, 1);
  const n = s.players.length;
  if (n === 0) return;
  if (!activeCardPause && idx < s.turnIndex) s.turnIndex -= 1;
  if (idx < s.startIndex) s.startIndex -= 1;
  s.turnIndex %= n;
  s.startIndex %= n;
  if (s.phase === 'deal' && s.dealInfo?.random && s.dealInfo.playerId === target) {
    // De gelote beginner is weg: wie nu echt begint, staat ook op het scherm.
    const p = s.players[s.startIndex];
    s.dealInfo = { playerId: p.id, year: p.cards[0]?.year ?? 0, random: true };
  }
  if (s.phase === 'standings' && s.reveal?.playerId === target) {
    s.reveal = null;
  }
  if (activeCardPause) {
    if (s.paused) {
      s.paused = false;
      s.pausedBy = null;
      s.pausedRemaining = null;
    }
    s.reveal = null;
    s.objection = null;
    fx.push({ type: 'fade', ms: 2000 });
    const w = s.players.find((x) => x.cards.length >= s.settings.goal);
    if (w) {
      win(s, w, fx);
    } else if (wasLastOfRound) {
      s.round += 1;
      s.turn = null;
      s.turnDrinks = [];
      s.drinks = [];
      s.drinkers.standings = s.players.map((x) => x.id);
      applyStandingsDrinks(s, fx);
      holdOrTimer(s, 'standings', TIMES.standings);
    } else {
      beginTurn(s, fx);
    }
  } else {
    autoAssignTwoPlayerGives(s);
    // Zonder slokken loopt de gewone timer gewoon door.
    if (s.waitProceed) syncDrinkTimer(s);
  }
  s.notice = { kind: 'info', text: `${name} is uit het spel gehaald`, until: s.now + 3000 };
  if (s.phase === 'stealing') maybeCloseSteal(s, fx);
}

function toLobby(s: GameState, fx: Effect[]) {
  resetPlayers(s);
  s.phase = 'lobby';
  s.deadline = null;
  s.turn = null;
  s.reveal = null;
  s.winnerId = null;
  s.objection = null;
  s.waitProceed = false;
  s.cardPause = false;
  s.lastBuy = null;
  s.paused = false;
  s.pausedBy = null;
  s.pausedRemaining = null;
  s.explainReady = [];
  s.drinks = [];
  s.turnDrinks = [];
  s.drinkers = { turn: [], standings: [] };
  // Toeschouwers mogen in de lobby gewoon meedoen.
  for (const sp of s.spectators) {
    if (s.players.length >= MAX_PLAYERS) break;
    const color = validColor(s, sp.color, null) ? sp.color : PLAYER_COLORS.find((c) => validColor(s, c.hex, null))?.hex;
    if (!color) break;
    s.players.push({
      id: sp.id,
      secret: sp.secret,
      name: sp.name,
      color,
      cards: [],
      tokens: startTokens(s),
      online: sp.online,
      joinedAt: sp.joinedAt,
      stats: newStats(),
    });
  }
  s.spectators = s.spectators.filter((sp) => !s.players.some((p) => p.id === sp.id));
  fx.push({ type: 'stop' });
}

function resetPlayers(s: GameState) {
  // Gespeelde nummers komen pas terug als de rest op is: onderop de stapel.
  const used: Song[] = [...s.discard];
  s.discard = [];
  for (const p of s.players) {
    p.cards = [];
    p.tokens = startTokens(s);
    p.stats = newStats();
    delete p.late;
  }
  for (const sp of s.spectators) sp.guessesCorrect = 0;
  s.deck = [...s.deck, ...used, ...s.played];
  s.played = [];
  s.songsPlayed = 0;
  s.skipped = [];
}

function rematch(s: GameState, fx: Effect[]) {
  // Nog niet gespeelde nummers geschud bovenop; gespeelde nummers onderop.
  const used = [...s.discard, ...s.played];
  s.discard = [];
  s.played = [];
  for (const p of s.players) {
    p.cards = [];
    p.stats = newStats();
    delete p.late;
  }
  for (const sp of s.spectators) sp.guessesCorrect = 0;
  s.songsPlayed = 0;
  const [rest, rng] = shuffle(s.deck, s.rng);
  s.rng = rng;
  s.deck = [...rest, ...used];
  deal(s, fx);
}
