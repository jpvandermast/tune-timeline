// Ronde 01: de host bepaalt het tempo (Doorgaan bij slokken) en beoordeelt titel + artiest.
// Eisen: docs/r01-1-eisen.md (A, B, C).
import { describe, expect, it } from 'vitest';
import { migrate } from '../engine';
import { toPublic } from '../public';
import { PHONE_INTENTS } from '../../net/messages';
import type { Card, GameState, Level } from '../types';
import { Sim, aid, songs } from './helpers';

const YEARS = Array.from({ length: 90 }, (_, i) => 1955 + ((i * 7) % 68));
const card = (y: number, id = `c${y}`): Card => ({ songId: id, year: y, title: `T${y}`, artist: `A${y}` });
const P = (sim: Sim, id: string) => sim.state.players.find((p) => p.id === id)!;
const replies = (r: { effects: { type: string; text?: string }[] }) =>
  r.effects.filter((e) => e.type === 'reply').map((e) => e.text);

/** n spelers (host p0), in "placing"; actieve speler heeft 1967/1985/1991/2004, nummer uit 1979 (goed = gat 1). */
function placing(opts: { n?: number; drinking?: boolean; level?: Level; activeIdx?: number } = {}) {
  const { n = 3, drinking = true, level = 'original' } = opts;
  const sim = new Sim(songs(YEARS), 5);
  for (let i = 0; i < n; i++) sim.join(`p${i}`, `Speler${i}`);
  sim.intent('p0', 'settings', { drinking, level });
  sim.start('p0');
  sim.until('turnStart');
  if (opts.activeIdx !== undefined) {
    // Laat een bepaalde speler aan de beurt zijn (bv. de host zelf).
    const st = structuredClone(sim.state);
    st.turnIndex = opts.activeIdx;
    st.turn = { ...st.turn!, playerId: st.players[opts.activeIdx].id };
    sim.state = st;
  }
  const active = sim.active().id;
  sim.intent(active, 'startSong');
  const st: GameState = structuredClone(sim.state);
  st.players.find((p) => p.id === active)!.cards = [1967, 1985, 1991, 2004].map((y) => card(y));
  st.turn!.song = { id: 'raadsel', uri: 'spotify:track:raadsel', title: 'Raadsel', artist: 'Iemand', year: 1979 };
  st.turn!.playing = true;
  sim.state = st;
  const others = st.players.filter((p) => p.id !== active).map((p) => p.id);
  return { sim, active, others };
}

/** Vastzetten op `slot`, iedereen past, onthulling. */
function lockAndReveal(sim: Sim, active: string, others: string[], slot: number, claim = false) {
  if (claim) sim.intent(active, 'claim', { on: true });
  sim.intent(active, 'pickSlot', { slot });
  sim.intent(active, 'lock');
  for (const id of others) sim.intent(id, 'pass');
  expect(sim.state.phase).toBe('reveal');
}

/** Spel dat net aan het einde van een ronde is: de laatste beurt van de ronde loopt (placing). */
function lastTurnOfRound(drinking: boolean) {
  const r = placing({ n: 2, drinking });
  // Zet de beurt zo dat na deze beurt de ronde om is.
  const st = structuredClone(r.sim.state);
  st.startIndex = (st.turnIndex + 1) % st.players.length;
  r.sim.state = st;
  return r;
}

describe('A. Doorgaan pas als de host klikt (als er slokken zijn)', () => {
  it('A1: mis met slokken: de onthulling blijft staan tot Doorgaan, ook na 60 s', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3); // fout
    expect(sim.state.drinks.some((d) => d.kind === 'drink' && d.playerId === active)).toBe(true);
    sim.advance(5000); // onthullings-animatie voorbij
    expect(sim.state.phase).toBe('reveal');
    expect(sim.state.waitProceed).toBe(true);
    expect(sim.state.deadline).toBeNull();
    sim.advance(60_000);
    sim.advance(60_000);
    expect(sim.state.phase).toBe('reveal');
    sim.intent('p0', 'proceed');
    expect(['turnStart', 'standings']).toContain(sim.state.phase);
    expect(sim.state.waitProceed).toBe(false);
  });
  it('A1/B7: na het oordeel met slokken (Titel/artiest fout!) wacht de uitslag op Doorgaan', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 1, true); // goed geplaatst, claim
    sim.advance(5000);
    expect(sim.state.phase).toBe('objection');
    sim.intent('p0', 'judge', { ok: false });
    sim.intent('p0', 'confirmJudge');
    expect(sim.state.drinks.some((d) => d.reason === 'Titel/artiest fout!' && d.playerId === active)).toBe(true);
    expect(sim.state).toMatchObject({ phase: 'objection', waitProceed: true, deadline: null });
    sim.advance(90_000);
    expect(sim.state.phase).toBe('objection');
    sim.intent('p0', 'proceed');
    expect(['turnStart', 'standings']).toContain(sim.state.phase);
  });
  it('A1: slokken van de onthulling blijven zichtbaar tijdens en na het oordeel (Original)', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3, true); // mis + claim
    const before = sim.state.drinks.map((d) => d.reason);
    expect(before).toContain('Mis!');
    sim.advance(5000);
    expect(sim.state.phase).toBe('objection');
    expect(sim.state.drinks.map((d) => d.reason)).toEqual(before);
    sim.intent('p0', 'judge', { ok: true });
    sim.intent('p0', 'confirmJudge');
    expect(sim.state.drinks.map((d) => d.reason)).toEqual(before);
    expect(sim.state.waitProceed).toBe(true);
  });
  it('A2: tussenstand met "Laatste plek"/"Gelijke stand" wacht op Doorgaan', () => {
    const { sim, active, others } = lastTurnOfRound(true);
    lockAndReveal(sim, active, others, 1); // goed, geen slokken bij de onthulling
    expect(sim.state.drinks).toEqual([]);
    sim.revealOver();
    expect(sim.state.phase).toBe('standings');
    expect(sim.state.drinks.some((d) => /Laatste plek|Gelijke stand/.test(d.reason))).toBe(true);
    expect(sim.state).toMatchObject({ waitProceed: true, deadline: null });
    sim.advance(120_000);
    expect(sim.state.phase).toBe('standings');
    sim.intent('p0', 'proceed');
    expect(sim.state.phase).toBe('turnStart');
  });
  it('A3: zonder drankspel gaat alles vanzelf door (onthulling + 10 s kaartje, tussenstand 6 s)', () => {
    const { sim, active, others } = lastTurnOfRound(false);
    lockAndReveal(sim, active, others, 3); // mis
    sim.revealOver();
    expect(sim.state.phase).toBe('standings');
    expect(sim.state.waitProceed).toBe(false);
    expect(sim.state.deadline).not.toBeNull();
    sim.advance(6000);
    expect(sim.state.phase).toBe('turnStart');
  });
  it('A3: drankspel aan maar geen slokken (goed, geen claim): vanzelf door', () => {
    const { sim, active, others } = placing({ n: 4 });
    lockAndReveal(sim, active, others, 1);
    expect(sim.state.drinks).toEqual([]);
    sim.revealOver();
    expect(['turnStart', 'standings']).toContain(sim.state.phase);
    expect(sim.state.waitProceed).toBe(false);
  });
  it('A3: na een goed oordeel zonder slokken: 10 s uitslag, geen wachten', () => {
    const { sim, active, others } = placing({ n: 4, drinking: false });
    lockAndReveal(sim, active, others, 1, true);
    sim.advance(5000);
    sim.intent('p0', 'judge', { ok: true });
    sim.intent('p0', 'confirmJudge');
    expect(sim.state.waitProceed).toBe(false);
    sim.advance(10_000);
    expect(['turnStart', 'standings']).toContain(sim.state.phase);
  });
  it('A4/B1: Doorgaan is geblokkeerd terwijl uitdelen nog openstaat; na uitdelen mag Doorgaan wel', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 1, true);
    sim.advance(5000);
    sim.intent('p0', 'judge', { ok: true });
    sim.intent('p0', 'confirmJudge');
    const give = sim.state.drinks.find((d) => d.kind === 'give' && d.playerId === active)!;
    expect(give).toBeDefined();
    expect(sim.state.waitProceed).toBe(true);
    // Doorgaan zonder dat er uitgedeeld is wordt genegeerd (ronde 04, B1).
    sim.intent('p0', 'proceed');
    expect(sim.state.phase).toBe('objection');
    sim.intent(active, 'giveSips', { drinkId: give.id, targetId: others[0] });
    sim.intent('p0', 'proceed');
    expect(['turnStart', 'standings']).toContain(sim.state.phase);
  });
  it('A4: tijdens het wachten mag de uitdeler nog kiezen', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 1, true);
    sim.advance(5000);
    sim.intent('p0', 'judge', { ok: true });
    sim.intent('p0', 'confirmJudge');
    const give = sim.state.drinks.find((d) => d.kind === 'give')!;
    sim.advance(30_000);
    sim.intent(active, 'giveSips', { drinkId: give.id, targetId: others[0] });
    expect(sim.state.drinks.find((d) => d.id === give.id)!.targetId).toBe(others[0]);
    expect(sim.state.waitProceed).toBe(true);
  });
  it('A4: er bestaat geen "Gedaan"-intent voor spelers', () => {
    expect(PHONE_INTENTS as readonly string[]).not.toContain('done');
    expect(PHONE_INTENTS as readonly string[]).not.toContain('drank');
  });
  it('A5/A6: de publieke status meldt het wachten, zonder deadline', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3);
    sim.advance(5000);
    const pub = toPublic(sim.state);
    expect(pub.waitProceed).toBe(true);
    expect(pub.deadline).toBeNull();
    expect(pub.hostId).toBe('p0');
    expect(pub.drinks.length).toBeGreaterThan(0);
  });
  it('Doorgaan tijdens de onthullings-animatie (nog geen wachtstand) doet niets', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3);
    sim.intent('p0', 'proceed');
    expect(sim.state.phase).toBe('reveal');
  });
});

describe('B. Alleen de host beoordeelt titel + artiest', () => {
  it('B5: de host beoordeelt zijn eigen beurt met dezelfde knoppen', () => {
    const { sim, active, others } = placing({ n: 3, activeIdx: 0, drinking: false });
    expect(active).toBe('p0');
    const t0 = P(sim, 'p0').tokens;
    lockAndReveal(sim, active, others, 1, true);
    sim.advance(5000);
    expect(sim.state.phase).toBe('objection');
    sim.intent('p0', 'judge', { ok: true });
    sim.intent('p0', 'confirmJudge');
    expect(sim.state.objection!.result!.ok).toBe(true);
    expect(P(sim, 'p0').tokens).toBe(t0 + 1);
  });
  it('B3: ook als niemand anders online is, wacht het oordeel op de host', () => {
    const { sim, active, others } = placing({ n: 3, drinking: false });
    lockAndReveal(sim, active, others, 1, true);
    sim.send({ type: 'presence', onlineIds: ['p0'] });
    sim.advance(5000);
    expect(sim.state.objection).toMatchObject({ open: true });
    sim.advance(60_000);
    expect(sim.state.objection!.open).toBe(true);
  });
  it('B4: Pro, Fout + Bevestigen met slokken → kaart weg, wacht op Doorgaan', () => {
    const { sim, active, others } = placing({ n: 3, level: 'pro' });
    lockAndReveal(sim, active, others, 1);
    sim.advance(5000);
    expect(sim.state.objection).toMatchObject({ mode: 'keep', open: true });
    sim.intent('p0', 'judge', { ok: false });
    sim.intent('p0', 'confirmJudge');
    expect(P(sim, active).cards).toHaveLength(4);
    expect(sim.state.drinks.some((d) => d.reason === 'Mis!')).toBe(true);
    expect(sim.state.waitProceed).toBe(true);
  });
  it('B4: Expert met goede steler: twee rijen, host beoordeelt beide en bevestigt één keer', () => {
    const { sim, active, others } = placing({ n: 3, level: 'expert', drinking: false });
    sim.intent(active, 'pickSlot', { slot: 1 });
    sim.intent(active, 'yearPick', { year: 1979 });
    sim.intent(active, 'lock');
    sim.intent(others[0], 'steal', { slot: 1, year: 1979 });
    sim.intent(others[1], 'pass');
    sim.advance(5000);
    const o = sim.state.objection!;
    expect(o.playerId).toBe(active);
    expect(o.extra?.playerId).toBe(others[0]);
    sim.intent('p0', 'judge', { ok: true });
    sim.intent('p0', 'judge', { ok: false, target: others[0] });
    sim.intent('p0', 'judge', { ok: true, target: others[0] }); // wisselen
    sim.intent('p0', 'judge', { ok: false, target: others[0] });
    sim.intent('p0', 'confirmJudge');
    expect(sim.state.objection).toMatchObject({ open: false, extra: { ok: false } });
    expect(P(sim, active).cards.some((c) => c.songId === 'raadsel')).toBe(true);
  });
  it('B6: na Bevestigen kan het oordeel niet meer gewisseld worden (alleen via het hostmenu)', () => {
    const { sim, active, others } = placing({ n: 3, drinking: false });
    lockAndReveal(sim, active, others, 1, true);
    sim.advance(5000);
    sim.intent('p0', 'judge', { ok: true });
    sim.intent('p0', 'confirmJudge');
    sim.intent('p0', 'judge', { ok: false });
    expect(sim.state.objection!.result!.ok).toBe(true);
  });
});

describe('C. Noodknop en randgevallen', () => {
  it('C1: Doorgaan kan ook vanaf de tv', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3);
    sim.advance(5000);
    sim.send({ type: 'tvProceed' });
    expect(['turnStart', 'standings']).toContain(sim.state.phase);
  });
  it('C1/C2: tv-acties kunnen niet van een telefoon komen (niet in de lijst van telefoon-intenties)', () => {
    for (const t of ['tvJudge', 'tvConfirmJudge', 'tvProceed', 'tvUnderstood', 'tick']) expect(PHONE_INTENTS as readonly string[]).not.toContain(t);
    for (const t of ['judge', 'confirmJudge', 'proceed']) expect(PHONE_INTENTS as readonly string[]).toContain(t);
    expect(PHONE_INTENTS as readonly string[]).not.toContain('objection');
  });
  it('C2: een speler die Doorgaan stuurt wordt genegeerd (met korte melding)', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3);
    sim.advance(5000);
    const r = sim.intent(others.find((x) => x !== 'p0') ?? active, 'proceed');
    expect(replies(r)[0]).toMatch(/host/);
    expect(sim.state.phase).toBe('reveal');
    expect(sim.state.waitProceed).toBe(true);
  });
  it('C2: verkeerd geheim of toeschouwer: genegeerd', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3);
    sim.advance(5000);
    sim.send({ type: 'proceed', playerId: 'p0', secret: 'fout', actionId: aid() } as never);
    expect(sim.state.phase).toBe('reveal');
  });
  it('C3: pauze tijdens het wachten: wachten blijft, geen timer na hervatten', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3);
    sim.advance(5000);
    sim.intent('p0', 'pause');
    const r = sim.intent('p0', 'proceed');
    expect(replies(r)[0]).toMatch(/pauze/);
    sim.send({ type: 'tvProceed' });
    expect(sim.state.phase).toBe('reveal');
    sim.intent('p0', 'pause');
    expect(sim.state).toMatchObject({ paused: false, waitProceed: true, deadline: null });
    sim.advance(60_000);
    expect(sim.state.phase).toBe('reveal');
    sim.intent('p0', 'proceed');
    expect(['turnStart', 'standings']).toContain(sim.state.phase);
  });
  it('C3: pauze tijdens een open oordeel: oordeel blijft open', () => {
    const { sim, active, others } = placing({ drinking: false });
    lockAndReveal(sim, active, others, 1, true);
    sim.advance(5000);
    sim.intent('p0', 'judge', { ok: true });
    sim.intent('p0', 'pause');
    sim.send({ type: 'tvConfirmJudge' });
    expect(sim.state.objection!.open).toBe(true);
    sim.intent('p0', 'pause');
    sim.advance(60_000);
    expect(sim.state.objection).toMatchObject({ open: true, verdict: true });
    sim.intent('p0', 'confirmJudge');
    expect(sim.state.objection!.open).toBe(false);
  });
  it('C3: tv herladen (resume) houdt het wachten en het open oordeel intact', () => {
    const a = placing();
    lockAndReveal(a.sim, a.active, a.others, 3);
    a.sim.advance(5000);
    a.sim.send({ type: 'resume' });
    expect(a.sim.state).toMatchObject({ phase: 'reveal', waitProceed: true, deadline: null });
    const b = placing({ drinking: false });
    lockAndReveal(b.sim, b.active, b.others, 1, true);
    b.sim.advance(5000);
    b.sim.intent('p0', 'judge', { ok: false });
    b.sim.send({ type: 'resume' });
    expect(b.sim.state).toMatchObject({ phase: 'objection', deadline: null, objection: { open: true, verdict: false } });
    const c = lastTurnOfRound(true);
    lockAndReveal(c.sim, c.active, c.others, 1);
    c.sim.revealOver();
    c.sim.send({ type: 'resume' });
    expect(c.sim.state).toMatchObject({ phase: 'standings', waitProceed: true, deadline: null });
  });
  it('C3: host valt weg tijdens het wachten: spel loopt niet vast, tv-noodknop werkt', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 1, true);
    sim.advance(5000);
    sim.send({ type: 'presence', onlineIds: others.filter((x) => x !== 'p0').concat(active === 'p0' ? [] : [active]) });
    expect(P(sim, 'p0').online).toBe(false);
    sim.send({ type: 'tvJudge', ok: false });
    sim.send({ type: 'tvConfirmJudge' });
    expect(sim.state.waitProceed).toBe(true);
    sim.send({ type: 'tvProceed' });
    expect(['turnStart', 'standings']).toContain(sim.state.phase);
  });
  it('C3: andere speler valt weg of komt terug tijdens het wachten: wachten blijft', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3);
    sim.advance(5000);
    sim.send({ type: 'presence', onlineIds: ['p0'] });
    sim.send({ type: 'presence', onlineIds: ['p0', 'p1', 'p2'] });
    expect(sim.state).toMatchObject({ phase: 'reveal', waitProceed: true });
  });
  it('C3/C4: "Ik speelde al" voor de host: de nieuwe telefoon krijgt de knoppen', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3);
    sim.advance(5000);
    sim.send({ type: 'reclaim', playerId: 'nieuw', secret: 'nieuw-geheim', actionId: aid(), target: 'p0' } as never);
    sim.send({ type: 'tvConfirmReclaim', requester: 'nieuw', ok: true });
    expect(sim.state.hostId).toBe('p0');
    expect(sim.state.waitProceed).toBe(true);
    sim.send({ type: 'proceed', playerId: 'p0', secret: 'nieuw-geheim', actionId: aid() } as never);
    expect(['turnStart', 'standings']).toContain(sim.state.phase);
  });
  it('C3: late instapper tijdens het wachten: wachten blijft', () => {
    const { sim, active, others } = lastTurnOfRound(true);
    lockAndReveal(sim, active, others, 1);
    sim.revealOver();
    expect(sim.state.phase).toBe('standings');
    sim.join('laat', 'Laat', 5);
    expect(sim.state.players.some((p) => p.id === 'laat')).toBe(true);
    expect(sim.state).toMatchObject({ phase: 'standings', waitProceed: true, deadline: null });
    sim.intent('p0', 'proceed');
    expect(sim.state.phase).toBe('turnStart');
  });
  it('C3: speler verwijderd tijdens het wachten: wachten blijft, Doorgaan werkt', () => {
    const { sim, active, others } = placing({ n: 4 });
    lockAndReveal(sim, active, others, 3);
    sim.advance(5000);
    const victim = others.find((x) => x !== 'p0')!;
    sim.intent('p0', 'removePlayer', { target: victim });
    expect(sim.state.players.some((p) => p.id === victim)).toBe(false);
    expect(sim.state.waitProceed).toBe(true);
    sim.intent('p0', 'proceed');
    expect(['turnStart', 'standings']).toContain(sim.state.phase);
  });
  it('C5/r04: plaatsing omdraaien naar goed zonder slokken zet 10 s pauze; terug naar mis wacht weer', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3);
    sim.advance(5000);
    sim.intent('p0', 'flipVerdict');
    expect(sim.state.reveal!.correct).toBe(true);
    expect(P(sim, active).cards.some((c) => c.songId === 'raadsel')).toBe(true);
    // Geen slokken meer na omdraaien -> gewone 10 s pauze (ronde 04).
    expect(sim.state.waitProceed).toBe(false);
    expect(sim.state.deadline).toBe(sim.now + 10_000);
    // Weer terug naar mis -> slokken terug, wacht weer op Doorgaan.
    sim.intent('p0', 'flipVerdict');
    expect(sim.state.reveal!.correct).toBe(false);
    expect(sim.state).toMatchObject({ waitProceed: true, deadline: null });
  });
  it('C5: titel + artiest omdraaien tijdens het wachten zet geen timer', () => {
    const { sim, active, others } = placing();
    lockAndReveal(sim, active, others, 3, true);
    sim.advance(5000);
    sim.intent('p0', 'judge', { ok: true });
    sim.intent('p0', 'confirmJudge');
    const t = P(sim, active).tokens;
    sim.intent('p0', 'flipClaim');
    expect(P(sim, active).tokens).toBe(t - 1);
    expect(sim.state).toMatchObject({ waitProceed: true, deadline: null });
  });
  it('oude opgeslagen status met stem-bezwaar wordt omgezet naar een open host-oordeel', () => {
    const { sim, active, others } = placing({ drinking: false });
    lockAndReveal(sim, active, others, 1, true);
    sim.advance(5000);
    const old = structuredClone(sim.state) as unknown as Record<string, unknown>;
    delete old.waitProceed;
    old.objection = { playerId: active, open: true, eligible: others, votes: {}, needed: 1, result: null, mode: 'earn', extra: null };
    old.deadline = sim.now + 6000;
    const m = migrate(old as unknown as GameState);
    expect(m.objection).toMatchObject({ open: true, verdict: null });
    expect(m.deadline).toBeNull();
    expect(m.waitProceed).toBe(false);
  });
});
