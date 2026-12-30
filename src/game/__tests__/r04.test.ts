// Ronde 04 (docs/r04-1-eisen.md): slokken kloppen altijd, naam aanpassen in de lobby, en 200+ potjes simulatie.
import { describe, expect, it } from 'vitest';
import { apply, createGame, hasOpenGives, migrate, newTurn } from '../engine';
import { sipRows, toPublic } from '../public';
import { DRINK_LEVELS, LEVELS, PLAYER_COLORS, SIPS, TIMES, drinkRules } from '../rules';
import { next } from '../rng';
import type { DrinkLevel, GameEvent, GameState, Level, Song } from '../types';

function makeSongs(n = 80): Song[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `s${i}`,
    uri: `spotify:track:s${i}`,
    title: `Nummer ${i}`,
    artist: `Artiest ${i}`,
    year: 1955 + (i % 70),
  }));
}

let seq = 0;
const aid = () => `r04-${++seq}`;

function send(s: GameState, playerId: string, ev: Record<string, unknown>, now = s.now + 100) {
  const p = s.players.find((x) => x.id === playerId);
  const secret = (ev.secret as string) ?? p?.secret ?? `sec-${playerId}`;
  return apply(s, { ...ev, playerId, secret, actionId: aid(), now } as GameEvent);
}

function ev(s: GameState, event: Record<string, unknown>, now = s.now + 100) {
  return apply(s, { ...event, now } as GameEvent);
}

function sipsMap(s: GameState): Record<string, number> {
  return Object.fromEntries(s.players.map((p) => [p.id, p.stats.sips]));
}

/** Maakt een spel klaar in de placing-fase van speler 0 (of gekozen speler), met voorspelbare kaarten en een gekozen raadseljaar. */
function setupPlacing(opts: {
  players?: number;
  drinkLevel?: DrinkLevel;
  level?: Level;
  goal?: 6 | 8 | 10 | 12;
  teams?: boolean;
  cards?: number[][];
  tokens?: number[];
  sips?: number[];
  songYear?: number;
  turnIndex?: number;
  startIndex?: number;
  round?: number;
}) {
  const count = opts.players ?? 3;
  let s = createGame({
    code: 'TEST',
    songs: makeSongs(80),
    seed: 123,
    now: 1000,
    settings: {
      drinking: true,
      drinkLevel: opts.drinkLevel ?? 'medium',
      level: opts.level ?? 'original',
      goal: opts.goal ?? 10,
      teams: opts.teams ?? false,
    },
  });
  for (let i = 0; i < count; i++) {
    s = send(s, `p${i}`, { type: 'join', name: `Team${i}`, color: PLAYER_COLORS[i].hex, secret: `sec${i}` }).state;
  }
  s = send(s, 'p0', { type: 'start' }).state;
  s = send(s, 'p0', { type: 'understood' }).state;
  s = ev(s, { type: 'tick' }, s.deadline! + 1).state; // deal -> turnStart
  s = ev(s, { type: 'tick' }, s.deadline! + 1).state; // turnStart -> placing
  s = structuredClone(s);
  s.startIndex = opts.startIndex ?? 0;
  s.turnIndex = opts.turnIndex ?? 0;
  s.round = opts.round ?? 1;
  s.players.forEach((p, i) => {
    const yrs = opts.cards?.[i] ?? [1980, 2000];
    p.cards = yrs.map((y, k) => ({ songId: `init-${i}-${k}`, year: y, title: `T${y}`, artist: `A${y}` }));
    p.tokens = opts.tokens?.[i] ?? 2;
    p.stats.sips = opts.sips?.[i] ?? 0;
  });
  const active = s.players[s.turnIndex];
  const year = opts.songYear ?? 1990;
  s.turn!.playerId = active.id;
  s.turn!.song = { id: 'raadsel', uri: 'spotify:track:r', title: 'Hit', artist: 'Band', year };
  s.turn!.playing = true;
  s.turn!.claim = (opts.level ?? 'original') !== 'original';
  return s;
}

describe('Ronde 04 — 7 uitgewerkte voorbeelden uit het plan', () => {
  it('Voorbeeld 1: 3 teams, Medium, mis & gestolen + foute steal; host tikt aan; proceed geblokkeerd', () => {
    let s = setupPlacing({
      players: 3,
      drinkLevel: 'medium',
      teams: true,
      cards: [[1980, 2000], [1985], [1995]],
      tokens: [2, 2, 2],
      sips: [4, 3, 2],
      songYear: 1990,
    });
    // p0 legt mis (slot 0 = voor 1980)
    s = send(s, 'p0', { type: 'pickSlot', slot: 0 }).state;
    s = send(s, 'p0', { type: 'lock' }).state;
    expect(s.phase).toBe('stealing');
    // p1 steelt goed (slot 1 = tussen 1980 en 2000), p2 steelt fout (slot 2 = na 2000)
    s = send(s, 'p1', { type: 'steal', slot: 1 }).state;
    s = send(s, 'p2', { type: 'steal', slot: 2 }).state;
    expect(s.phase).toBe('reveal');
    expect(sipsMap(s)).toEqual({ p0: 6, p1: 3, p2: 3 });

    // Na animatie: groot kaartje + waitProceed
    s = ev(s, { type: 'tick' }, s.deadline! + 1).state;
    expect(s.waitProceed).toBe(true);
    expect(hasOpenGives(s)).toBe(true);

    // Doorgaan via telefoon én tv worden genegeerd (B1)
    s = send(s, 'p0', { type: 'proceed' }).state;
    expect(s.phase).toBe('reveal');
    s = ev(s, { type: 'tvProceed' }).state;
    expect(s.phase).toBe('reveal');

    const give = s.drinks.find((d) => d.kind === 'give')!;
    // Andere speler (p2) mag niet uitdelen, en uitdeler (p1) mag niet aan zichzelf (B2, B5)
    s = send(s, 'p2', { type: 'giveSips', drinkId: give.id, targetId: 'p0' }).state;
    expect(s.drinks.find((d) => d.id === give.id)!.targetId).toBeNull();
    s = send(s, 'p1', { type: 'giveSips', drinkId: give.id, targetId: 'p1' }).state;
    expect(s.drinks.find((d) => d.id === give.id)!.targetId).toBeNull();

    // Host (p0) tikt p2 aan namens p1; tweede tik van p1 op p0 telt niet meer (B2)
    s = send(s, 'p0', { type: 'giveSips', drinkId: give.id, targetId: 'p2' }).state;
    expect(sipsMap(s)).toEqual({ p0: 6, p1: 3, p2: 5 });
    expect(s.notice?.text).toContain('Team1 geeft 2 slokken aan Team2');
    s = send(s, 'p1', { type: 'giveSips', drinkId: give.id, targetId: 'p0' }).state;
    expect(sipsMap(s)).toEqual({ p0: 6, p1: 3, p2: 5 });

    // Nu mag Doorgaan wel
    s = send(s, 'p0', { type: 'proceed' }).state;
    expect(s.phase).toBe('turnStart');
    expect(sipsMap(s)).toEqual({ p0: 6, p1: 3, p2: 5 });
  });

  it('Voorbeeld 2: 2 teams, Veel, perfecte beurt → slokken direct naar de ander (B6)', () => {
    let s = setupPlacing({
      players: 2,
      drinkLevel: 'veel',
      teams: true,
      sips: [5, 7],
      songYear: 1990,
    });
    s = send(s, 'p0', { type: 'pickSlot', slot: 1 }).state;
    s = send(s, 'p0', { type: 'claim', on: true }).state;
    s = send(s, 'p0', { type: 'lock' }).state;
    if (s.phase === 'stealing') s = send(s, 'p1', { type: 'pass' }).state;
    s = ev(s, { type: 'tick' }, s.deadline! + 1).state; // reveal -> objection
    s = send(s, 'p0', { type: 'judge', ok: true }).state;
    s = send(s, 'p0', { type: 'confirmJudge' }).state;

    expect(hasOpenGives(s)).toBe(false);
    expect(sipsMap(s)).toEqual({ p0: 5, p1: 10 });
    expect(s.waitProceed).toBe(true);
    s = send(s, 'p0', { type: 'proceed' }).state;
    expect(s.phase).toBe('turnStart');
    expect(sipsMap(s)).toEqual({ p0: 5, p1: 10 });
  });

  it('Voorbeeld 3: Mis op Extreem, host draait om naar goed (10 s) en weer terug (wachten)', () => {
    let s = setupPlacing({
      players: 3,
      drinkLevel: 'extreem',
      sips: [10, 8, 6],
      songYear: 1990,
    });
    s = send(s, 'p0', { type: 'pickSlot', slot: 0 }).state; // mis
    s = send(s, 'p0', { type: 'lock' }).state;
    s = send(s, 'p1', { type: 'pass' }).state;
    s = send(s, 'p2', { type: 'pass' }).state;
    expect(sipsMap(s)).toEqual({ p0: 17, p1: 9, p2: 7 });
    s = ev(s, { type: 'tick' }, s.deadline! + 1).state; // cardPause
    expect(s.waitProceed).toBe(true);
    expect(s.deadline).toBeNull();

    // Omdraaien -> Goed
    s = send(s, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(s)).toEqual({ p0: 10, p1: 8, p2: 6 });
    expect(s.waitProceed).toBe(false);
    expect(s.deadline).toBe(s.now + TIMES.cardPause);

    // Nogmaals omdraaien -> Mis
    s = send(s, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(s)).toEqual({ p0: 17, p1: 9, p2: 7 });
    expect(s.waitProceed).toBe(true);
    expect(s.deadline).toBeNull();
  });

  it('Voorbeeld 4: Omdraaien in de tussenstand verandert wie laatste staat (1× en 2×)', () => {
    let s = setupPlacing({
      players: 3,
      drinkLevel: 'medium',
      cards: [[1980, 2000], [1970, 1985, 2010], [1960, 1975, 1995, 2015]],
      tokens: [2, 1, 2],
      sips: [3, 4, 2],
      songYear: 1990,
      startIndex: 1, // p0 (index 0) is laatste van de ronde! (0+1)%3 === 1
      turnIndex: 0,
      round: 2,
    });
    s = send(s, 'p0', { type: 'pickSlot', slot: 0 }).state; // mis
    s = send(s, 'p0', { type: 'lock' }).state;
    s = send(s, 'p1', { type: 'pass' }).state;
    s = send(s, 'p2', { type: 'pass' }).state;
    expect(sipsMap(s)).toEqual({ p0: 5, p1: 5, p2: 3 });

    s = ev(s, { type: 'tick' }, s.deadline! + 1).state; // cardPause
    s = send(s, 'p0', { type: 'proceed' }).state; // -> standings
    expect(s.phase).toBe('standings');
    expect(sipsMap(s)).toEqual({ p0: 6, p1: 5, p2: 3 });

    // Omdraaien in tussenstand -> p0 goed -> p1 is nu laatste!
    s = send(s, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(s)).toEqual({ p0: 3, p1: 5, p2: 2 });
    expect(s.drinks.some((d) => d.reason === 'Laatste plek!' && d.playerId === 'p1')).toBe(true);

    // Nogmaals omdraaien -> terug naar mis -> exact als stap 2
    s = send(s, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(s)).toEqual({ p0: 6, p1: 5, p2: 3 });
  });

  it('Voorbeeld 5: Titel + artiest omgedraaid fout→goed→fout→goed (vóór en ná uitdelen)', () => {
    let s = setupPlacing({
      players: 3,
      drinkLevel: 'veel',
      tokens: [2, 2, 2],
      sips: [6, 4, 5],
      songYear: 1990,
    });
    s = send(s, 'p0', { type: 'pickSlot', slot: 1 }).state; // goed
    s = send(s, 'p0', { type: 'claim', on: true }).state;
    s = send(s, 'p0', { type: 'lock' }).state;
    s = send(s, 'p1', { type: 'pass' }).state;
    s = send(s, 'p2', { type: 'pass' }).state;
    s = ev(s, { type: 'tick' }, s.deadline! + 1).state; // objection
    s = send(s, 'p0', { type: 'judge', ok: false }).state;
    s = send(s, 'p0', { type: 'confirmJudge' }).state;
    expect(sipsMap(s)).toEqual({ p0: 8, p1: 4, p2: 5 });
    expect(hasOpenGives(s)).toBe(false);

    // flipClaim -> Goed: claimWrong eraf, Perfecte beurt open -> proceed geblokkeerd
    s = send(s, 'p0', { type: 'flipClaim' }).state;
    expect(s.players[0].tokens).toBe(3);
    expect(sipsMap(s)).toEqual({ p0: 6, p1: 4, p2: 5 });
    expect(hasOpenGives(s)).toBe(true);
    s = send(s, 'p0', { type: 'proceed' }).state;
    expect(s.phase).toBe('objection');

    // p0 deelt uit aan p1
    const give = s.drinks.find((d) => d.kind === 'give')!;
    s = send(s, 'p0', { type: 'giveSips', drinkId: give.id, targetId: 'p1' }).state;
    expect(sipsMap(s)).toEqual({ p0: 6, p1: 7, p2: 5 });

    // 2×: terug naar Fout
    s = send(s, 'p0', { type: 'flipClaim' }).state;
    expect(s.players[0].tokens).toBe(2);
    expect(sipsMap(s)).toEqual({ p0: 8, p1: 4, p2: 5 });

    // 3×: weer Goed → gaat meteen weer naar p1 (perfectTo onthouden)
    s = send(s, 'p0', { type: 'flipClaim' }).state;
    expect(s.players[0].tokens).toBe(3);
    expect(sipsMap(s)).toEqual({ p0: 6, p1: 7, p2: 5 });
    expect(hasOpenGives(s)).toBe(false);
  });

  it('Voorbeeld 6: Omdraaien in tussenstand na een late instapper raakt de late instapper nooit', () => {
    let s = setupPlacing({
      players: 3,
      drinkLevel: 'medium',
      cards: [[1980], [1970, 2000], [1975, 2005]],
      tokens: [2, 2, 2],
      sips: [0, 0, 0],
      songYear: 1990,
      startIndex: 1,
      turnIndex: 0,
      round: 1,
    });
    s = send(s, 'p0', { type: 'pickSlot', slot: 0 }).state; // mis (1990 > 1980)
    s = send(s, 'p0', { type: 'lock' }).state;
    s = send(s, 'p1', { type: 'pass' }).state;
    s = send(s, 'p2', { type: 'pass' }).state;
    s = ev(s, { type: 'tick' }, s.deadline! + 1).state;
    s = send(s, 'p0', { type: 'proceed' }).state; // standings (round 2)
    expect(sipsMap(s)).toEqual({ p0: 3, p1: 1, p2: 1 });

    // p3 stapt laat in tijdens tussenstand (1 kaart, 0 slokken)
    s = send(s, 'p3', { type: 'join', name: 'Laat', color: PLAYER_COLORS[3].hex, secret: 'sec3' }).state;
    expect(sipsMap(s)).toEqual({ p0: 3, p1: 1, p2: 1, p3: 0 });

    // flipVerdict -> p0 goed -> p0,p1,p2 hebben allemaal 2 kaarten & 2 tokens -> Gelijke stand voor die 3, niet p3!
    s = send(s, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(s)).toEqual({ p0: 1, p1: 1, p2: 1, p3: 0 });

    // Terug naar mis -> exact als voorheen
    s = send(s, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(s)).toEqual({ p0: 3, p1: 1, p2: 1, p3: 0 });
  });

  it('Voorbeeld 7: Omdraaien in tussenstand levert winnende kaart op → geen tussenstandstraf, Doorgaan/timer → win', () => {
    let s = setupPlacing({
      players: 3,
      drinkLevel: 'medium',
      goal: 6,
      cards: [[1970, 1980, 1985, 1995, 2005], [1972, 1982, 1992], [1974, 1984]],
      tokens: [2, 2, 2],
      sips: [4, 3, 2],
      songYear: 1990,
      startIndex: 1,
      turnIndex: 0,
    });
    s = send(s, 'p0', { type: 'pickSlot', slot: 0 }).state; // mis
    s = send(s, 'p0', { type: 'lock' }).state;
    s = send(s, 'p1', { type: 'pass' }).state;
    s = send(s, 'p2', { type: 'pass' }).state;
    s = ev(s, { type: 'tick' }, s.deadline! + 1).state;
    s = send(s, 'p0', { type: 'proceed' }).state; // standings: p2 laatste (+1)
    expect(sipsMap(s)).toEqual({ p0: 6, p1: 4, p2: 4 });

    // Omdraaien -> p0 heeft 6 kaarten (doel!) -> geen standings-straf
    const sGood = send(s, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(sGood)).toEqual({ p0: 4, p1: 3, p2: 2 });
    expect(sGood.drinks).toEqual([]);
    expect(sGood.waitProceed).toBe(false);
    expect(sGood.deadline).toBe(sGood.now + TIMES.standings);

    // Timer loopt af -> win!
    const sWin = ev(sGood, { type: 'tick' }, sGood.deadline! + 1).state;
    expect(sWin.phase).toBe('winner');
    expect(sWin.winnerId).toBe('p0');
    expect(sWin.drinks.some((d) => d.kind === 'bak' && d.playerId === 'p2')).toBe(true);

    // Of 2× omdraaien vóór doorgaan -> terug naar mis en gewone beurt
    const sBack = send(sGood, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(sBack)).toEqual({ p0: 6, p1: 4, p2: 4 });
    const sNext = send(sBack, 'p0', { type: 'proceed' }).state;
    expect(sNext.phase).toBe('turnStart');
  });
});

describe('Ronde 04 — Omdraaien randgevallen, pauze, weghalen, herladen en migrate', () => {
  it('flipVerdict met mislukte steal houdt de steal-straf intact; Pro/Expert herstelt Perfecte beurt (1×, 2×, 3×)', () => {
    let s = setupPlacing({
      players: 3,
      level: 'pro',
      drinkLevel: 'veel',
      cards: [[1980, 2000], [1985], [1995]],
      sips: [0, 0, 0],
      songYear: 1990,
    });
    s = send(s, 'p0', { type: 'pickSlot', slot: 1 }).state; // goed
    s = send(s, 'p0', { type: 'lock' }).state;
    s = send(s, 'p1', { type: 'steal', slot: 0 }).state; // foute steal
    s = send(s, 'p2', { type: 'pass' }).state;
    s = ev(s, { type: 'tick' }, s.deadline! + 1).state; // objection
    s = send(s, 'p0', { type: 'judge', ok: true }).state;
    s = send(s, 'p0', { type: 'confirmJudge' }).state;
    // p1 heeft foute steal (+3), p0 heeft open Perfecte beurt (3)
    const give = s.drinks.find((d) => d.kind === 'give')!;
    s = send(s, 'p0', { type: 'giveSips', drinkId: give.id, targetId: 'p2' }).state;
    expect(sipsMap(s)).toEqual({ p0: 0, p1: 3, p2: 3 });

    // 1× flipVerdict -> Mis: p2 -3, p0 +3 (Mis) +1 (Niemand), p1 blijft +3 (steal) +1 (Niemand), p2 +1 (Niemand)
    s = send(s, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(s)).toEqual({ p0: 4, p1: 4, p2: 1 });
    expect(s.drinks.some((d) => d.reason === 'Mislukte steal' && d.playerId === 'p1')).toBe(true);

    // 2× flipVerdict -> weer Goed: Perfecte beurt gaat meteen weer naar p2, steal blijft
    s = send(s, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(s)).toEqual({ p0: 0, p1: 3, p2: 3 });
    expect(hasOpenGives(s)).toBe(false);

    // 3× flipVerdict -> weer Mis
    s = send(s, 'p0', { type: 'flipVerdict' }).state;
    expect(sipsMap(s)).toEqual({ p0: 4, p1: 4, p2: 1 });
  });

  it('flipVerdict tijdens animatie, tijdens open oordeel, en tijdens pauze + hervatten', () => {
    // 1. Tijdens animatie (cardPause uit): timer blijft intact
    let s1 = setupPlacing({ players: 3, drinkLevel: 'medium', songYear: 1990 });
    s1 = send(s1, 'p0', { type: 'pickSlot', slot: 0 }).state;
    s1 = send(s1, 'p0', { type: 'lock' }).state;
    s1 = send(s1, 'p1', { type: 'pass' }).state;
    s1 = send(s1, 'p2', { type: 'pass' }).state;
    const animDeadline = s1.deadline;
    expect(s1.cardPause).toBe(false);
    s1 = send(s1, 'p0', { type: 'flipVerdict' }).state;
    expect(s1.deadline).toBe(animDeadline);
    expect(sipsMap(s1)).toEqual({ p0: 0, p1: 0, p2: 0 });
    s1 = ev(s1, { type: 'tick' }, s1.deadline! + 1).state;
    expect(s1.cardPause).toBe(true);
    expect(s1.waitProceed).toBe(false); // geen slokken -> 10 s timer

    // 2. Bij open oordeel: geen timer, waitProceed blijft uit
    let s2 = setupPlacing({ players: 3, drinkLevel: 'medium', songYear: 1990 });
    s2 = send(s2, 'p0', { type: 'pickSlot', slot: 0 }).state;
    s2 = send(s2, 'p0', { type: 'claim', on: true }).state;
    s2 = send(s2, 'p0', { type: 'lock' }).state;
    s2 = send(s2, 'p1', { type: 'pass' }).state;
    s2 = send(s2, 'p2', { type: 'pass' }).state;
    s2 = ev(s2, { type: 'tick' }, s2.deadline! + 1).state; // objection open
    expect(s2.objection?.open).toBe(true);
    s2 = send(s2, 'p0', { type: 'flipVerdict' }).state;
    expect(s2.waitProceed).toBe(false);
    expect(s2.deadline).toBeNull();
    expect(sipsMap(s2)).toEqual({ p0: 0, p1: 0, p2: 0 });

    // 3. Tijdens pauze in cardPause: omdraaien naar goed zet pausedRemaining -> hervatten loopt door!
    let s3 = setupPlacing({ players: 3, drinkLevel: 'medium', songYear: 1990 });
    s3 = send(s3, 'p0', { type: 'pickSlot', slot: 0 }).state;
    s3 = send(s3, 'p0', { type: 'lock' }).state;
    s3 = send(s3, 'p1', { type: 'pass' }).state;
    s3 = send(s3, 'p2', { type: 'pass' }).state;
    s3 = ev(s3, { type: 'tick' }, s3.deadline! + 1).state; // cardPause, waitProceed = true
    s3 = send(s3, 'p0', { type: 'pause' }).state;
    expect(s3.paused).toBe(true);
    s3 = send(s3, 'p0', { type: 'flipVerdict' }).state; // geen slokken meer
    expect(s3.waitProceed).toBe(false);
    expect(s3.pausedRemaining).toBe(TIMES.cardPause);
    expect(s3.deadline).toBeNull();
    s3 = send(s3, 'p0', { type: 'pause' }).state; // hervatten
    expect(s3.paused).toBe(false);
    expect(s3.deadline).toBe(s3.now + TIMES.cardPause);
    s3 = ev(s3, { type: 'tick' }, s3.deadline! + 1).state;
    expect(s3.phase).toBe('turnStart');
  });

  it('Uitdeler die aan de beurt is weghalen: midden in ronde, laatste van ronde, beginner van ronde, en bij winnende kaart', () => {
    // Midden in ronde: [p0, p1, p2], start=0, turn=1 (p1) -> verwijder p1 -> p2 aan de beurt
    let s1 = setupPlacing({ players: 3, startIndex: 0, turnIndex: 1, songYear: 1990 });
    s1 = send(s1, 'p1', { type: 'pickSlot', slot: 1 }).state;
    s1 = send(s1, 'p1', { type: 'claim', on: true }).state;
    s1 = send(s1, 'p1', { type: 'lock' }).state;
    s1 = send(s1, 'p0', { type: 'pass' }).state;
    s1 = send(s1, 'p2', { type: 'pass' }).state;
    // Tijdens animatie geweigerd
    const rAnim = send(s1, 'p0', { type: 'removePlayer', target: 'p1' });
    expect(rAnim.state.players.length).toBe(3);
    s1 = ev(s1, { type: 'tick' }, s1.deadline! + 1).state; // objection open
    const rOpen = send(s1, 'p0', { type: 'removePlayer', target: 'p1' });
    expect(rOpen.state.players.length).toBe(3);
    s1 = send(s1, 'p0', { type: 'judge', ok: true }).state;
    s1 = send(s1, 'p0', { type: 'confirmJudge' }).state; // cardPause met open give van p1
    expect(hasOpenGives(s1)).toBe(true);
    s1 = send(s1, 'p0', { type: 'removePlayer', target: 'p1' }).state;
    expect(s1.players.map((p) => p.id)).toEqual(['p0', 'p2']);
    expect(s1.phase).toBe('turnStart');
    expect(s1.turn!.playerId).toBe('p2');
    expect(hasOpenGives(s1)).toBe(false);

    // Laatste van ronde: [p0, p1, p2], start=0, turn=2 (p2) -> verwijder p2 -> standings, round+1
    let s2 = setupPlacing({ players: 3, startIndex: 0, turnIndex: 2, round: 1, songYear: 1990 });
    s2 = send(s2, 'p2', { type: 'pickSlot', slot: 0 }).state;
    s2 = send(s2, 'p2', { type: 'lock' }).state;
    s2 = send(s2, 'p0', { type: 'pass' }).state;
    s2 = send(s2, 'p1', { type: 'pass' }).state;
    s2 = ev(s2, { type: 'tick' }, s2.deadline! + 1).state; // cardPause
    s2 = send(s2, 'p0', { type: 'removePlayer', target: 'p2' }).state;
    expect(s2.phase).toBe('standings');
    expect(s2.round).toBe(2);
    expect(s2.reveal).toBeNull();

    // Beginner van ronde: [p0, p1, p2], start=1 (p1), turn=1 (p1) -> verwijder p1 -> p2 is nieuwe beginner én aan de beurt
    let s3 = setupPlacing({ players: 3, startIndex: 1, turnIndex: 1, round: 1, songYear: 1990 });
    s3 = send(s3, 'p1', { type: 'pickSlot', slot: 0 }).state;
    s3 = send(s3, 'p1', { type: 'lock' }).state;
    s3 = send(s3, 'p0', { type: 'pass' }).state;
    s3 = send(s3, 'p2', { type: 'pass' }).state;
    s3 = ev(s3, { type: 'tick' }, s3.deadline! + 1).state;
    s3 = send(s3, 'p0', { type: 'removePlayer', target: 'p1' }).state;
    expect(s3.phase).toBe('turnStart');
    expect(s3.turn!.playerId).toBe('p2');
    expect(s3.startIndex).toBe(1); // p2 in [p0, p2]

    // Had de winnende kaart: wordt weggehaald vóór endTurn -> wint NIET
    let s4 = setupPlacing({
      players: 3,
      goal: 6,
      cards: [[1980], [1970, 1975, 1980, 1995, 2005], [1985]],
      startIndex: 0,
      turnIndex: 1,
      songYear: 1990,
    });
    s4 = send(s4, 'p1', { type: 'pickSlot', slot: 3 }).state; // 6e kaart!
    s4 = send(s4, 'p1', { type: 'claim', on: true }).state;
    s4 = send(s4, 'p1', { type: 'lock' }).state;
    s4 = send(s4, 'p0', { type: 'pass' }).state;
    s4 = send(s4, 'p2', { type: 'pass' }).state;
    s4 = ev(s4, { type: 'tick' }, s4.deadline! + 1).state;
    s4 = send(s4, 'p0', { type: 'judge', ok: true }).state;
    s4 = send(s4, 'p0', { type: 'confirmJudge' }).state;
    s4 = send(s4, 'p0', { type: 'removePlayer', target: 'p1' }).state;
    expect(s4.phase).toBe('turnStart');
    expect(s4.winnerId).toBeNull();
  });

  it('Van 3 naar 2 spelers met open uitdeelbeurt (B6), tv herladen (resume), tvGiveSips, en migrate op oud spel', () => {
    let s = setupPlacing({ players: 3, drinkLevel: 'medium', songYear: 1990 });
    s = send(s, 'p0', { type: 'pickSlot', slot: 1 }).state;
    s = send(s, 'p0', { type: 'claim', on: true }).state;
    s = send(s, 'p0', { type: 'lock' }).state;
    s = send(s, 'p1', { type: 'pass' }).state;
    s = send(s, 'p2', { type: 'pass' }).state;
    s = ev(s, { type: 'tick' }, s.deadline! + 1).state;
    s = send(s, 'p0', { type: 'judge', ok: true }).state;
    s = send(s, 'p0', { type: 'confirmJudge' }).state;
    expect(hasOpenGives(s)).toBe(true);

    // Tv herladen (resume) houdt open give intact en telt niets dubbel
    const resumed = ev(s, { type: 'resume' }).state;
    expect(hasOpenGives(resumed)).toBe(true);
    expect(resumed.waitProceed).toBe(true);
    expect(sipsMap(resumed)).toEqual({ p0: 0, p1: 0, p2: 0 });

    // Tv-noodknop tvGiveSips werkt
    const tvGiven = ev(resumed, { type: 'tvGiveSips', drinkId: resumed.drinks[0].id, targetId: 'p1' }).state;
    expect(sipsMap(tvGiven)).toEqual({ p0: 0, p1: 2, p2: 0 });
    expect(hasOpenGives(tvGiven)).toBe(false);

    // Verwijder p2 -> blijven 2 spelers over (p0, p1) -> open give van p0 gaat via B6 direct naar p1!
    const two = send(s, 'p0', { type: 'removePlayer', target: 'p2' }).state;
    expect(two.players.length).toBe(2);
    expect(hasOpenGives(two)).toBe(false);
    expect(sipsMap(two)).toEqual({ p0: 0, p1: 2 });

    // Migrate op oud spel (zonder turnDrinks/drinkers/scope/playerIds) in standings, turnStart, en 2-spelers open give
    const oldStandings = structuredClone(s) as unknown as Record<string, unknown>;
    delete oldStandings.turnDrinks;
    delete oldStandings.drinkers;
    oldStandings.phase = 'standings';
    const m1 = migrate(oldStandings as unknown as GameState);
    expect(m1.reveal).toBeNull(); // mag niet omdraaien in oude standings
    const m2 = migrate(m1);
    expect(m2).toEqual(m1); // 2× migrate is idempotent

    // Open give buiten reveal/objection/standings vervalt bij migrate
    const oldTurn = structuredClone(s);
    oldTurn.phase = 'turnStart';
    expect(migrate(oldTurn).drinks).toEqual([]);
  });

  it('Meerdere open uitdeelbeurten tegelijk (B4) en open uitdeelbeurt in de tussenstand', () => {
    const s = setupPlacing({ players: 3, drinkLevel: 'medium' });
    s.phase = 'standings';
    s.waitProceed = true;
    s.drinks = [
      { id: 'g1', kind: 'give', playerId: 'p1', sips: 2, reason: 'Gestolen! Deel uit', targetId: null, scope: 'place' },
      { id: 'g2', kind: 'give', playerId: 'p2', sips: 2, reason: 'Perfecte beurt! Deel uit', targetId: null, scope: 'perfect' },
    ];
    // Proceed geblokkeerd
    expect(send(s, 'p0', { type: 'proceed' }).state.phase).toBe('standings');
    expect(ev(s, { type: 'tvProceed' }).state.phase).toBe('standings');
    // Eerste uitdelen -> nog steeds 1 open -> geblokkeerd
    const s1 = send(s, 'p0', { type: 'giveSips', drinkId: 'g1', targetId: 'p0' }).state;
    expect(send(s1, 'p0', { type: 'proceed' }).state.phase).toBe('standings');
    // Tweede uitdelen -> nu wel doorgaan
    const s2 = ev(s1, { type: 'tvGiveSips', drinkId: 'g2', targetId: 'p1' }).state;
    expect(sipsMap(s2)).toEqual({ p0: 2, p1: 2, p2: 0 });
    expect(send(s2, 'p0', { type: 'proceed' }).state.phase).toBe('turnStart');
  });
});

describe('Ronde 04 — review: speler weghalen laat geen slokken wegvallen', () => {
  // 3 spelers: A legt mis, B steelt en moet nog uitdelen, het grote kaartje staat er.
  const stolen = () => {
    let s = createGame({ code: 'TEST', songs: [], seed: 1, now: 1000, settings: { drinking: true } });
    ['A', 'B', 'C'].forEach((id, i) => {
      s = apply(s, { type: 'join', actionId: `j${id}`, playerId: id, secret: id, name: id, color: PLAYER_COLORS[i].hex, now: 1000 }).state;
    });
    s.hostId = 'C';
    s.phase = 'reveal';
    s.turn = newTurn('A');
    s.cardPause = true;
    s.waitProceed = true;
    s.drinks = [
      { id: 'd1', kind: 'drink', playerId: 'A', sips: 2, reason: 'Mis & gestolen!', scope: 'place' },
      { id: 'd2', kind: 'give', playerId: 'B', sips: 2, reason: 'Gestolen! Deel uit', scope: 'place', targetId: null },
    ];
    return s;
  };
  const host = (s: GameState, id: string, e: object) =>
    apply(s, { actionId: id, playerId: 'C', secret: 'C', now: 2000, ...e } as GameEvent);

  it('actieve speler weghalen wacht tot de steler heeft uitgedeeld', () => {
    const no = host(stolen(), 'r1', { type: 'removePlayer', target: 'A' });
    expect(no.state.players).toHaveLength(3);
    expect(no.state.drinks.some((d) => d.id === 'd2')).toBe(true);
    expect(no.effects).toContainEqual(expect.objectContaining({ type: 'reply', playerId: 'C' }));
    const given = host(no.state, 'g1', { type: 'giveSips', drinkId: 'd2', targetId: 'C' }).state;
    const yes = host(given, 'r2', { type: 'removePlayer', target: 'A' }).state;
    expect(yes.players.map((p) => p.id)).toEqual(['B', 'C']);
    expect(yes.players.find((p) => p.id === 'C')!.stats.sips).toBe(2);
  });

  it('wie weg is, staat niet meer als ontvanger in beeld', () => {
    const s = stolen();
    s.drinks[1].targetId = 'A';
    s.turn = newTurn('B');
    expect(host(s, 'r3', { type: 'removePlayer', target: 'A' }).state.drinks).toEqual([]);
  });
});

describe('Ronde 04 — Naam, teamleden en kleur aanpassen in de lobby (A2–A5)', () => {
  it('controleert lege/dubbele naam, behoudt te lange eigen naam, maakt leden leeg, en negeert na start', () => {
    let s = createGame({ code: 'LOBB', songs: makeSongs(20), seed: 1, now: 1000, settings: { teams: true } });
    s = send(s, 'p0', { type: 'join', name: 'De Hitmachines', color: PLAYER_COLORS[0].hex, members: ['Josse', 'Tim'], secret: 's0' }).state;
    s = send(s, 'p1', { type: 'join', name: 'Kookabura', color: PLAYER_COLORS[1].hex, members: ['Sem'], secret: 's1' }).state;

    // Nieuw instappen heeft GEEN dubbele-naam-controle (A5)
    const dupJoin = send(s, 'p2', { type: 'join', name: 'kookabura', color: PLAYER_COLORS[2].hex, secret: 's2' });
    expect(dupJoin.state.players.length).toBe(3);
    s = dupJoin.state;

    // Lege naam geweigerd
    const rEmpty = send(s, 'p1', { type: 'join', name: '   ', color: PLAYER_COLORS[3].hex });
    expect(rEmpty.effects.some((x) => x.type === 'reply' && x.text === 'Vul een naam in.')).toBe(true);
    expect(rEmpty.state.players[1].color).toBe(PLAYER_COLORS[1].hex); // atomisch

    // Dubbele naam hoofdletter-ongevoelig geweigerd
    const rDup = send(s, 'p1', { type: 'join', name: 'de hitmachines', color: PLAYER_COLORS[3].hex });
    expect(rDup.effects.some((x) => x.type === 'reply' && x.text === 'Die naam is al gekozen. Kies een andere.')).toBe(true);
    expect(rDup.state.players[1].color).toBe(PLAYER_COLORS[1].hex);

    // Bezette kleur atomisch geweigerd
    const rCol = send(s, 'p1', { type: 'join', name: 'NieuweNaam', color: PLAYER_COLORS[0].hex });
    expect(rCol.effects.some((x) => x.type === 'reply' && x.text.includes('kleur'))).toBe(true);
    expect(rCol.state.players[1].name).toBe('Kookabura');

    // Alleen kleur wijzigen met al dubbele eigen naam (p1 & p2 hebben beide kookabura) mag!
    const rOwnDup = send(s, 'p1', { type: 'join', name: 'Kookabura', color: PLAYER_COLORS[4].hex });
    expect(rOwnDup.state.players[1].color).toBe(PLAYER_COLORS[4].hex);
    s = rOwnDup.state;

    // Teamleden leegmaken (A3) en members niet meesturen (behoudt leden)
    s = send(s, 'p0', { type: 'join', name: 'De Hitmachines', color: PLAYER_COLORS[0].hex }).state; // geen members
    expect(s.players[0].members).toEqual(['Josse', 'Tim']);
    s = send(s, 'p0', { type: 'join', name: 'De Hitmachines', color: PLAYER_COLORS[0].hex, members: ['', ''] }).state;
    expect(s.players[0].members).toBeUndefined();

    // Teams uit: 14-letter eigen naam blijft heel bij alleen kleur wijzigen
    s = send(s, 'p0', { type: 'settings', teams: false }).state;
    s = send(s, 'p0', { type: 'join', name: 'De Hitmachines', color: PLAYER_COLORS[5].hex }).state;
    expect(s.players[0].name).toBe('De Hitmachines');
    expect(s.players[0].color).toBe(PLAYER_COLORS[5].hex);

    // Na start (fase explain): aanpassen genegeerd (A5)
    s = send(s, 'p0', { type: 'start' }).state;
    expect(s.phase).toBe('explain');
    const afterStart = send(s, 'p0', { type: 'join', name: 'Anders', color: PLAYER_COLORS[6].hex }).state;
    expect(afterStart.players[0].name).toBe('De Hitmachines');
    expect(afterStart.players[0].color).toBe(PLAYER_COLORS[5].hex);
  });

  it('drinkRules klopt voor alle spelniveaus × drankniveaus (D2, D3, C5)', () => {
    for (const dl of DRINK_LEVELS) {
      for (const lv of LEVELS) {
        const rules = drinkRules(dl, lv);
        const byLabel = Object.fromEntries(rules.map((r) => [r.label, r]));
        expect(byLabel['Mis'].amount).toBe(String(SIPS[dl].miss));
        expect(byLabel['Niemand goed'].when).toContain('bovenop Mis');
        expect(byLabel['Perfect'].when).toContain('titel + artiest goed');
        expect(byLabel['Laatste'].when).toContain('Na elke ronde');
        expect(byLabel['Gelijke stand'].when).toContain('Na elke ronde');
        if (lv === 'original') {
          expect(byLabel['Titel fout']).toBeDefined();
          expect(byLabel['Mis'].when).not.toContain('titel');
        } else {
          expect(byLabel['Titel fout']).toBeUndefined();
          expect(byLabel['Mis'].when).toContain('titel + artiest fout');
        }
        for (const r of rules) expect(r.when.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('Ronde 04 — E5: 210 willekeurige potjes simulatie (0 verschillen)', () => {
  it('speelt 210 potjes (2, 4 en 10 spelers, alle niveaus) zonder enkel telverschil', () => {
    const counts = [2, 4, 10] as const;
    let seed = 20261230;
    const rand = () => {
      const [r, nextSeed] = next(seed);
      seed = nextSeed;
      return r;
    };
    const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];

    let games = 0;
    let flipChecks = 0;

    for (let g = 0; g < 210; g++) {
      const playerCount = counts[g % counts.length];
      const level = LEVELS[g % LEVELS.length];
      const drinkLevel = DRINK_LEVELS[Math.floor(g / 3) % DRINK_LEVELS.length];
      let s = createGame({
        code: `G${g}`,
        songs: makeSongs(150),
        seed: 1000 + g * 17,
        now: 1000,
        settings: { drinking: true, drinkLevel, level, goal: 6, teams: g % 2 === 0 },
      });
      for (let i = 0; i < playerCount; i++) {
        s = send(s, `p${i}`, { type: 'join', name: `Sp${i}`, color: PLAYER_COLORS[i].hex, secret: `sec${i}` }).state;
      }
      s = send(s, 'p0', { type: 'start' }).state;
      s = send(s, 'p0', { type: 'understood' }).state;
      s = ev(s, { type: 'tick' }, s.deadline! + 1).state; // deal -> turnStart

      // Onafhankelijke teller uit toPublic(...).drinks vlak vóór Doorgaan / einde fase
      const expected: Record<string, number> = Object.fromEntries(s.players.map((p) => [p.id, 0]));
      let lastTurnCounted: { id: string; sips: number }[] = [];
      let lateJoined = false;
      let removedOne = false;

      const recordScreen = (st: GameState, isTurn: boolean) => {
        const pub = toPublic(st);
        const added: { id: string; sips: number }[] = [];
        for (const d of pub.drinks) {
          if (d.kind === 'bak') continue;
          if (d.kind === 'drink' && d.playerId) {
            expected[d.playerId] = (expected[d.playerId] ?? 0) + d.sips;
            added.push({ id: d.playerId, sips: d.sips });
          } else if (d.kind === 'all') {
            for (const id of d.playerIds ?? pub.players.map((p) => p.id)) {
              if (pub.players.some((p) => p.id === id)) {
                expected[id] = (expected[id] ?? 0) + d.sips;
                added.push({ id, sips: d.sips });
              }
            }
          } else if (d.kind === 'give') {
            expect(d.targetId).toBeTruthy(); // nooit een open give gemist!
            expected[d.targetId!] = (expected[d.targetId!] ?? 0) + d.sips;
            added.push({ id: d.targetId!, sips: d.sips });
          }
        }
        if (isTurn) lastTurnCounted = added;
      };

      const resolveGives = (st: GameState) => {
        let cur = st;
        for (const d of cur.drinks.filter((x) => x.kind === 'give' && !x.targetId)) {
          const targets = cur.players.filter((p) => p.id !== d.playerId);
          const tgt = pick(targets);
          const mode = Math.floor(rand() * 3);
          if (mode === 0) cur = send(cur, d.playerId!, { type: 'giveSips', drinkId: d.id, targetId: tgt.id }).state;
          else if (mode === 1) cur = send(cur, cur.hostId!, { type: 'giveSips', drinkId: d.id, targetId: tgt.id }).state;
          else cur = ev(cur, { type: 'tvGiveSips', drinkId: d.id, targetId: tgt.id }).state;
        }
        return cur;
      };

      let steps = 0;
      while (s.phase !== 'winner' && steps < 2500) {
        steps++;
        // Invariant: niemand onder 0
        for (const p of s.players) expect(p.stats.sips).toBeGreaterThanOrEqual(0);

        if (s.phase === 'turnStart') {
          // Soms een late instapper
          if (!lateJoined && s.players.length < 10 && s.round <= 2 && rand() < 0.08) {
            const used = new Set(s.players.map((p) => p.color));
            const free = PLAYER_COLORS.find((c) => !used.has(c.hex));
            if (free) {
              const id = `late${g}`;
              s = send(s, id, { type: 'join', name: 'Laat', color: free.hex, secret: 'secl' }).state;
              expected[id] = 0;
              lateJoined = true;
            }
          }
          s = ev(s, { type: 'tick' }, s.deadline! + 1).state;
        } else if (s.phase === 'placing') {
          const active = s.players.find((p) => p.id === s.turn!.playerId)!;
          const yrs = active.cards.map((c) => c.year);
          const songY = s.turn!.song!.year;
          const goodSlot = yrs.findIndex((y) => songY <= y);
          const rightSlot = goodSlot < 0 ? yrs.length : goodSlot;
          const wantGood = rand() < 0.7;
          const slot = wantGood ? rightSlot : (rightSlot + 1) % (yrs.length + 1);
          s = send(s, active.id, { type: 'pickSlot', slot }).state;
          if (level === 'original' && rand() < 0.4) s = send(s, active.id, { type: 'claim', on: true }).state;
          if (level === 'expert') s = send(s, active.id, { type: 'yearPick', year: wantGood ? songY : songY + 5 }).state;
          s = send(s, active.id, { type: 'lock' }).state;
        } else if (s.phase === 'stealing') {
          const active = s.players.find((p) => p.id === s.turn!.playerId)!;
          for (const id of [...s.turn!.stealEligible]) {
            if (s.phase !== 'stealing') break;
            if (rand() < 0.25) {
              const stSlot = Math.floor(rand() * (active.cards.length + 1));
              s = send(s, id, { type: 'steal', slot: stSlot, ...(level === 'expert' ? { year: s.turn!.song!.year + (rand() < 0.5 ? 0 : 3) } : {}) }).state;
            } else {
              s = send(s, id, { type: 'pass' }).state;
            }
          }
          if (s.phase === 'stealing') s = ev(s, { type: 'tick' }, s.deadline! + 1).state;
        } else if (s.phase === 'reveal') {
          if (!s.cardPause) {
            s = ev(s, { type: 'tick' }, s.deadline! + 1).state;
            continue;
          }
          // Soms tv herladen tijdens uitdelen
          if (hasOpenGives(s) && rand() < 0.2) s = ev(s, { type: 'resume' }).state;
          s = resolveGives(s);
          // Soms omdraaien en vergelijken (of 2× omdraaien)
          if (toPublic(s).canFlipVerdict && rand() < 0.12) {
            const before = sipsMap(s);
            s = send(s, s.hostId!, { type: 'flipVerdict' }).state;
            s = resolveGives(s);
            if (rand() < 0.5) {
              // 2× omdraaien moet exact terug naar before
              s = send(s, s.hostId!, { type: 'flipVerdict' }).state;
              s = resolveGives(s);
              expect(sipsMap(s)).toEqual(before);
              flipChecks++;
            }
          }
          // Soms een niet-host speler verwijderen als er >= 3 spelers zijn
          if (!removedOne && s.players.length >= 3 && rand() < 0.04) {
            const victim = s.players.find((p) => p.id !== s.hostId && p.id !== s.turn?.playerId);
            if (victim) {
              s = send(s, s.hostId!, { type: 'removePlayer', target: victim.id }).state;
              removedOne = true;
            }
          }
          recordScreen(s, true);
          if (s.waitProceed) s = send(s, s.hostId!, { type: 'proceed' }).state;
          else s = ev(s, { type: 'tick' }, s.deadline! + 1).state;
        } else if (s.phase === 'objection') {
          if (s.objection!.open) {
            s = send(s, s.hostId!, { type: 'judge', ok: rand() < 0.6 }).state;
            if (s.objection!.extra) s = send(s, s.hostId!, { type: 'judge', ok: rand() < 0.5, target: s.objection!.extra.playerId }).state;
            s = send(s, s.hostId!, { type: 'confirmJudge' }).state;
            continue;
          }
          s = resolveGives(s);
          if (toPublic(s).canFlipClaim && rand() < 0.15) {
            const before = sipsMap(s);
            s = send(s, s.hostId!, { type: 'flipClaim' }).state;
            s = resolveGives(s);
            if (rand() < 0.5) {
              s = send(s, s.hostId!, { type: 'flipClaim' }).state;
              s = resolveGives(s);
              expect(sipsMap(s)).toEqual(before);
              flipChecks++;
            }
          }
          recordScreen(s, true);
          if (s.waitProceed) s = send(s, s.hostId!, { type: 'proceed' }).state;
          else s = ev(s, { type: 'tick' }, s.deadline! + 1).state;
        } else if (s.phase === 'standings') {
          // Soms in de tussenstand omdraaien (verifieer ook 2× omdraaien)
          if (toPublic(s).canFlipVerdict && rand() < 0.25) {
            const before = sipsMap(s);
            // Trek eerst de oude beurtstraffen af uit onze onafhankelijke teller als we 1× omdraaien
            const sFlip = send(s, s.hostId!, { type: 'flipVerdict' }).state;
            const sFlip2 = resolveGives(sFlip);
            const sBack = send(sFlip2, s.hostId!, { type: 'flipVerdict' }).state;
            expect(sipsMap(sBack)).toEqual(before);
            flipChecks++;
            if (rand() < 0.5) {
              // Houd de omgedraaide versie: we corrigeren onze eigen lijst voor de teruggedraaide beurtstraffen
              // (alleen als er geen mislukte steals of claims in die beurt zaten, zodat de eigen lijst exact blijft)
              const simple = !s.turnDrinks.some((d) => d.scope === 'steal' || d.scope === 'claim');
              if (simple) {
                for (const item of lastTurnCounted) expected[item.id] -= item.sips;
                s = sFlip2;
              }
            }
          }
          recordScreen(s, false);
          if (s.waitProceed) s = send(s, s.hostId!, { type: 'proceed' }).state;
          else s = ev(s, { type: 'tick' }, s.deadline! + 1).state;
        }
      }

      expect(s.phase).toBe('winner');
      const rows = sipRows(toPublic(s));
      for (const row of rows) {
        expect(row.sips).toBe(expected[row.player.id]);
      }
      games++;
    }

    expect(games).toBe(210);
    expect(flipChecks).toBeGreaterThan(20);
  }, 30_000);
});
