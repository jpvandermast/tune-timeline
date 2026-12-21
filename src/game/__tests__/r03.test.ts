// Ronde 03: pauze met groot kaartje na de onthulling. Eisen: docs/r03-1-eisen.md (A, B, C).
import { describe, expect, it } from 'vitest';
import { migrate } from '../engine';
import { toPublic } from '../public';
import { TIMES } from '../rules';
import type { Card, GameState, Level } from '../types';
import { Sim, songs } from './helpers';

const YEARS = Array.from({ length: 90 }, (_, i) => 1955 + ((i * 7) % 68));
const card = (y: number): Card => ({ songId: `c${y}`, year: y, title: `T${y}`, artist: `A${y}` });
const NEXT = ['turnStart', 'standings'];

/** 3 spelers (host p0), nummer uit 1979 op het spel; goed = gat 1, fout = gat 3. */
function turn(opts: { slot: number; drinking?: boolean; claim?: boolean; level?: Level; steal?: number; lastOfRound?: boolean; goal?: number }) {
  const sim = new Sim(songs(YEARS), 5);
  for (let i = 0; i < 3; i++) sim.join(`p${i}`, `Speler${i}`);
  sim.intent('p0', 'settings', { drinking: opts.drinking ?? false, level: opts.level ?? 'original' });
  sim.start('p0');
  sim.until('turnStart');
  const active = sim.active().id;
  sim.intent(active, 'startSong');
  const st: GameState = structuredClone(sim.state);
  st.players.find((p) => p.id === active)!.cards = [1967, 1985, 1991, 2004].map(card);
  st.turn!.song = { id: 'raadsel', uri: 'spotify:track:raadsel', title: 'Raadsel', artist: 'Iemand', year: 1979 };
  st.turn!.playing = true;
  st.startIndex = (st.turnIndex + (opts.lastOfRound ? 1 : 2)) % 3;
  if (opts.goal) st.settings.goal = opts.goal as GameState['settings']['goal'];
  sim.state = st;
  const others = st.players.filter((p) => p.id !== active).map((p) => p.id);
  if (opts.claim) sim.intent(active, 'claim', { on: true });
  sim.intent(active, 'pickSlot', { slot: opts.slot });
  sim.intent(active, 'lock');
  others.forEach((id, i) => (i === 0 && opts.steal !== undefined ? sim.intent(id, 'steal', { slot: opts.steal }) : sim.intent(id, 'pass')));
  expect(sim.state.phase).toBe('reveal');
  return { sim, active, others };
}
const judge = (sim: Sim, ok: boolean) => {
  sim.advance(TIMES.reveal);
  expect(sim.state).toMatchObject({ phase: 'objection', cardPause: false, objection: { open: true } });
  sim.intent('p0', 'judge', { ok });
  sim.intent('p0', 'confirmJudge');
};

describe('A. Pauze zonder slokken', () => {
  for (const [naam, o] of [
    ['drankspel uit, goed', { slot: 1 }],
    ['drankspel uit, mis', { slot: 3 }],
    ['drankspel uit, gestolen', { slot: 3, steal: 1 }],
    ['drankspel aan zonder slokken', { slot: 1, drinking: true }],
  ] as const) {
    it(`A1: ${naam}: na de animatie precies 10 s, dan vanzelf verder`, () => {
      const { sim } = turn(o);
      expect(sim.state.cardPause).toBe(false);
      sim.advance(TIMES.revealAnim);
      expect(sim.state).toMatchObject({ phase: 'reveal', cardPause: true, waitProceed: false });
      expect(sim.state.deadline! - sim.now).toBe(10_000);
      sim.advance(9_999);
      expect(sim.state.phase).toBe('reveal');
      sim.advance(1);
      expect(NEXT).toContain(sim.state.phase);
      expect(sim.state.cardPause).toBe(false);
    });
  }
  it('de animaties op de tv (vliegen 2,1 + 0,8 s, wegvallen 2,4 + 0,6 s) passen vóór de pauze', () => {
    expect(TIMES.revealAnim).toBeGreaterThanOrEqual(3000);
  });
  it('A2: de host kan eerder door; vóór het kaartje doet de knop niets', () => {
    const { sim } = turn({ slot: 1 });
    sim.intent('p0', 'proceed');
    expect(sim.state).toMatchObject({ phase: 'reveal', cardPause: false });
    sim.advance(TIMES.revealAnim);
    sim.intent('p0', 'proceed');
    expect(NEXT).toContain(sim.state.phase);
  });
  it('A2: andere spelers worden genegeerd; de tv-noodknop werkt', () => {
    const { sim } = turn({ slot: 1 });
    sim.advance(TIMES.revealAnim);
    const before = sim.state.deadline;
    for (const id of ['p1', 'p2']) sim.intent(id, 'proceed');
    expect(sim.state).toMatchObject({ phase: 'reveal', cardPause: true, deadline: before });
    sim.send({ type: 'tvProceed' });
    expect(NEXT).toContain(sim.state.phase);
  });
  it('A3: titel + artiest (Original): eerst het oordeel, dan 10 s', () => {
    const { sim } = turn({ slot: 1, claim: true });
    judge(sim, true);
    expect(sim.state).toMatchObject({ phase: 'objection', cardPause: true, waitProceed: false });
    expect(sim.state.deadline! - sim.now).toBe(10_000);
    sim.advance(9_999);
    expect(sim.state.phase).toBe('objection');
    sim.advance(1);
    expect(NEXT).toContain(sim.state.phase);
  });
  for (const ok of [true, false])
    it(`A3: Pro, oordeel ${ok ? 'goed' : 'fout'}: daarna 10 s, host kan eerder door`, () => {
      const { sim } = turn({ slot: 1, level: 'pro' });
      judge(sim, ok);
      expect(sim.state.reveal!.correct).toBe(ok);
      expect(sim.state.deadline! - sim.now).toBe(10_000);
      sim.intent('p1', 'proceed');
      expect(sim.state.phase).toBe('objection');
      sim.intent('p0', 'proceed');
      expect(NEXT).toContain(sim.state.phase);
    });
});

describe('B. Met slokken', () => {
  it('B1/B2: mis: wacht zonder timer, met het kaartje; na Doorgaan geen extra 10 s', () => {
    const { sim } = turn({ slot: 3, drinking: true });
    sim.advance(TIMES.revealAnim);
    expect(sim.state).toMatchObject({ phase: 'reveal', cardPause: true, waitProceed: true, deadline: null });
    sim.advance(120_000);
    expect(sim.state).toMatchObject({ phase: 'reveal', cardPause: true, waitProceed: true, deadline: null });
    sim.intent('p0', 'proceed');
    expect(NEXT).toContain(sim.state.phase);
  });
  it('B1/B2: uitdelen na het oordeel: ook na het kiezen blijft het wachten, zonder timer', () => {
    const { sim, active, others } = turn({ slot: 1, drinking: true, claim: true });
    judge(sim, true);
    expect(sim.state).toMatchObject({ cardPause: true, waitProceed: true, deadline: null });
    sim.intent(active, 'giveSips', { drinkId: sim.state.drinks.find((d) => d.kind === 'give')!.id, targetId: others[0] });
    sim.advance(60_000);
    expect(sim.state).toMatchObject({ phase: 'objection', cardPause: true, waitProceed: true, deadline: null });
    sim.intent('p0', 'proceed');
    expect(NEXT).toContain(sim.state.phase);
  });
});

describe('C. Kaartje op elke telefoon', () => {
  it('C2/C3: de publieke status heeft tijdens de pauze het kaartje, de uitslag en de steals', () => {
    const { sim, others } = turn({ slot: 3, steal: 1 });
    sim.advance(TIMES.revealAnim);
    const pub = toPublic(sim.state);
    expect(pub).toMatchObject({ cardPause: true, reveal: { stolenBy: others[0], song: { title: 'Raadsel', artist: 'Iemand', year: 1979 } } });
  });
});

describe('Bijzondere situaties', () => {
  it('laatste beurt van een ronde: eerst de pauze, dan de tussenstand', () => {
    const { sim } = turn({ slot: 1, lastOfRound: true });
    sim.advance(TIMES.revealAnim);
    expect(sim.state).toMatchObject({ phase: 'reveal', cardPause: true });
    sim.advance(10_000);
    expect(sim.state).toMatchObject({ phase: 'standings', cardPause: false });
    expect(sim.state.deadline! - sim.now).toBe(TIMES.standings);
  });
  it('winnende beurt: eerst de pauze, dan de winnaar', () => {
    const { sim, active } = turn({ slot: 1, goal: 5 });
    sim.advance(TIMES.revealAnim);
    expect(sim.state).toMatchObject({ phase: 'reveal', cardPause: true, winnerId: null });
    sim.advance(10_000);
    expect(sim.state).toMatchObject({ phase: 'winner', winnerId: active, cardPause: false });
  });
  it('hostmenu-pauze: de resterende tijd loopt daarna verder', () => {
    const { sim } = turn({ slot: 1 });
    sim.advance(TIMES.revealAnim);
    sim.advance(4_000);
    sim.intent('p0', 'pause');
    sim.advance(60_000);
    sim.send({ type: 'tvProceed' });
    expect(sim.state).toMatchObject({ phase: 'reveal', cardPause: true, paused: true });
    sim.intent('p0', 'pause');
    expect(sim.state.cardPause).toBe(true);
    expect(sim.state.deadline! - sim.now).toBe(6_000);
    sim.advance(6_000);
    expect(NEXT).toContain(sim.state.phase);
  });
  for (const claim of [false, true])
    it(`tv herladen tijdens de 10 s (${claim ? 'na oordeel' : 'onthulling'}): kaartje blijft en telt weer af`, () => {
      const { sim } = turn({ slot: 1, claim });
      if (claim) judge(sim, true);
      else sim.advance(TIMES.revealAnim);
      const phase = sim.state.phase;
      sim.now += 30_000;
      sim.state = migrate(structuredClone(sim.state));
      sim.send({ type: 'resume' });
      expect(sim.state).toMatchObject({ phase, cardPause: true, waitProceed: false });
      expect(sim.state.deadline! - sim.now).toBe(10_000);
      sim.advance(10_000);
      expect(NEXT).toContain(sim.state.phase);
    });
  it('tv herladen bij slokken: wachten en kaartje blijven', () => {
    const { sim } = turn({ slot: 3, drinking: true });
    sim.advance(TIMES.revealAnim);
    sim.send({ type: 'resume' });
    expect(sim.state).toMatchObject({ phase: 'reveal', cardPause: true, waitProceed: true, deadline: null });
  });
  it('host weggevallen: de 10 s lopen gewoon af', () => {
    const { sim } = turn({ slot: 1 });
    sim.advance(TIMES.revealAnim);
    sim.send({ type: 'presence', onlineIds: ['p1', 'p2'] });
    sim.advance(10_000);
    expect(NEXT).toContain(sim.state.phase);
  });
  it('bewaard spel van vóór ronde 03 dat op "Doorgaan" wachtte: kaartje erbij, wachten blijft', () => {
    const { sim } = turn({ slot: 3, drinking: true });
    sim.advance(TIMES.revealAnim);
    const old = structuredClone(sim.state) as Partial<GameState>;
    delete old.cardPause;
    expect(migrate(old as GameState)).toMatchObject({ cardPause: true, waitProceed: true });
  });
});
