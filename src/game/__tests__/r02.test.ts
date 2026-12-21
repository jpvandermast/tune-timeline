// Ronde 02 (docs/r02-1-eisen.md): drankniveaus (A), slokkenlijst (B) en willekeurige beginner (C).
import { describe, expect, it } from 'vitest';
import { createGame, migrate } from '../engine';
import { sipRows, toPublic } from '../public';
import { correctSlots, drawIndex, drawProgress, drinkRules, insertCard, oldestStartIndex, songToCard, TIMES } from '../rules';
import type { DrinkLevel, GameState, Level } from '../types';
import { Sim, songs } from './helpers';

const YEARS = Array.from({ length: 60 }, (_, i) => 1960 + ((i * 7) % 56));

/** Verwachte aantallen, letterlijk overgenomen uit de tabel in docs/r02-1-eisen.md (A2). */
const TABLE: Record<DrinkLevel, Record<string, number>> = {
  medium: { mis: 1, niemand: 1, gestolen: 2, steler: 2, steal: 1, perfect: 2, titel: 1, laatste: 1, gelijk: 1 },
  veel: { mis: 3, niemand: 1, gestolen: 4, steler: 3, steal: 3, perfect: 3, titel: 2, laatste: 2, gelijk: 1 },
  extreem: { mis: 6, niemand: 1, gestolen: 7, steler: 4, steal: 4, perfect: 4, titel: 3, laatste: 3, gelijk: 2 },
};
const NIVEAUS = Object.keys(TABLE) as DrinkLevel[];

function game(n: number, settings: Record<string, unknown>, seed = 42) {
  const sim = new Sim(songs(YEARS), seed);
  for (let i = 0; i < n; i++) sim.join(`p${i}`);
  sim.intent('p0', 'settings', settings);
  sim.start('p0');
  return sim;
}

/** Tot het plaatsen; geeft goede en foute gaten voor het lopende nummer. */
function placing(drinkLevel: DrinkLevel, level: Level = 'original') {
  const sim = game(3, { drinking: true, drinkLevel, level });
  sim.until('placing');
  const a = sim.active();
  const song = sim.playing();
  // Een tweede kaart, zodat er twee foute gaten zijn.
  a.cards = insertCard(a.cards, { ...songToCard(song), songId: 'extra', year: song.year > 1987 ? 1955 : 2020 });
  const good = correctSlots(a.cards.map((c) => c.year), song.year);
  const wrong = [0, 1, 2].filter((x) => !good.includes(x));
  const others = sim.state.players.filter((p) => p.id !== a.id).map((p) => p.id);
  return { sim, active: a.id, good: good[0], wrong, others };
}
const sipsFor = (s: GameState, reason: string) => s.drinks.filter((d) => d.reason === reason).map((d) => d.sips);

describe.each(NIVEAUS)('A2: slokken op niveau %s', (niveau) => {
  const t = TABLE[niveau];

  it('mis, niemand goed en mislukte steal', () => {
    const { sim, active, wrong, others } = placing(niveau);
    expect(wrong.length).toBe(2);
    sim.intent(active, 'pickSlot', { slot: wrong[0] });
    sim.intent(active, 'lock');
    sim.intent(others[0], 'steal', { slot: wrong[1] });
    sim.intent(others[1], 'pass');
    expect(sim.state.phase).toBe('reveal');
    expect(sipsFor(sim.state, 'Mis!')).toEqual([t.mis]);
    expect(sipsFor(sim.state, 'Niemand goed!')).toEqual([t.niemand]);
    expect(sipsFor(sim.state, 'Mislukte steal')).toEqual([t.steal]);
    const sips = (id: string) => sim.state.players.find((p) => p.id === id)!.stats.sips;
    expect(sips(active)).toBe(t.mis + t.niemand);
    expect(sips(others[0])).toBe(t.steal + t.niemand);
    expect(sips(others[1])).toBe(t.niemand);
  });

  it('mis en gestolen; de steler deelt uit', () => {
    const { sim, active, good, wrong, others } = placing(niveau);
    sim.intent(active, 'pickSlot', { slot: wrong[0] });
    sim.intent(active, 'lock');
    sim.intent(others[0], 'steal', { slot: good });
    sim.intent(others[1], 'pass');
    expect(sipsFor(sim.state, 'Mis & gestolen!')).toEqual([t.gestolen]);
    expect(sipsFor(sim.state, 'Gestolen! Deel uit')).toEqual([t.steler]);
    const give = sim.state.drinks.find((d) => d.kind === 'give')!;
    sim.intent(others[0], 'giveSips', { drinkId: give.id, targetId: others[1] });
    expect(sim.state.players.find((p) => p.id === others[1])!.stats.sips).toBe(t.steler);
  });

  it.each([
    ['original', true],
    ['original', false],
    ['pro', true],
  ] as const)('titel + artiest (%s, goed: %s)', (level, ok) => {
    const { sim, active, good, others } = placing(niveau, level);
    sim.intent(active, 'pickSlot', { slot: good });
    sim.intent(active, 'claim', { on: true });
    sim.intent(active, 'lock');
    for (const o of others) sim.intent(o, 'pass');
    sim.until('objection');
    sim.intent('p0', 'judge', { ok });
    sim.intent('p0', 'confirmJudge');
    if (ok) expect(sipsFor(sim.state, 'Perfecte beurt! Deel uit')).toEqual([t.perfect]);
    else expect(sipsFor(sim.state, 'Titel/artiest fout!')).toEqual([t.titel]);
    expect(sim.state.waitProceed).toBe(true); // A5: nog steeds wachten op de host
  });

  it.each([true, false])('tussenstand (gelijke stand: %s)', (tie) => {
    const sim = game(2, { drinking: true, drinkLevel: niveau });
    sim.until('turnStart');
    const st = structuredClone(sim.state);
    st.startIndex = (st.turnIndex + 1) % 2;
    if (!tie) st.players[0].tokens = 0;
    sim.state = st;
    sim.intent('p0', 'skipTurn');
    expect(sim.state.phase).toBe('standings');
    if (tie) expect(sipsFor(sim.state, 'Gelijke stand!')).toEqual([t.gelijk]);
    else expect(sipsFor(sim.state, 'Laatste plek!')).toEqual([t.laatste]);
    expect(sim.state.waitProceed).toBe(true);
  });

  it('A3: de uitleg toont dezelfde aantallen', () => {
    const txt = Object.fromEntries(drinkRules(niveau, 'original').map((r) => [r.label, r.text.match(/\d+/g)!.map(Number)]));
    expect(txt).toEqual({
      Mis: [t.mis],
      Gestolen: [t.gestolen, t.steler],
      'Foute steal': [t.steal],
      Perfect: [t.perfect],
      'Titel fout': [t.titel],
      Laatste: [t.laatste],
      'Niemand goed': [t.niemand],
      'Gelijke stand': [t.gelijk],
    });
  });
});

describe('A1: niveau kiezen', () => {
  it('alleen de host, alleen in de lobby, alleen geldige niveaus', () => {
    const sim = new Sim(songs(YEARS));
    sim.join('p0');
    sim.join('p1');
    sim.intent('p1', 'settings', { drinking: true, drinkLevel: 'extreem', starter: 'random' });
    expect(sim.state.settings).toMatchObject({ drinking: false, drinkLevel: 'medium', starter: 'oldest' });
    sim.intent('p0', 'settings', { drinking: true, drinkLevel: 'veel' });
    expect(toPublic(sim.state).settings).toMatchObject({ drinking: true, drinkLevel: 'veel' });
    sim.intent('p0', 'settings', { drinkLevel: 'dodelijk', starter: 'ik' });
    expect(sim.state.settings).toMatchObject({ drinkLevel: 'veel', starter: 'oldest' });
    sim.start('p0');
    sim.intent('p0', 'settings', { drinkLevel: 'extreem' });
    expect(sim.state.settings.drinkLevel).toBe('veel');
  });

  it('een bewaard spel van vóór ronde 02 met drankspel aan telt als Medium', () => {
    const oud = structuredClone(createGame({ code: 'ABCD', songs: songs(YEARS), seed: 1, now: 1, settings: { drinking: true } }));
    const kaal = oud.settings as unknown as Record<string, unknown>;
    delete kaal.drinkLevel;
    delete kaal.starter;
    expect(migrate(oud).settings).toMatchObject({ drinking: true, drinkLevel: 'medium', starter: 'oldest' });
    expect(migrate({ ...oud, settings: { ...oud.settings, drinking: false } }).settings.drinking).toBe(false);
  });
});

describe('B: slokkenlijst', () => {
  function ended(drinking: boolean) {
    const sim = game(4, { drinking, teams: true });
    sim.until('turnStart');
    const st = structuredClone(sim.state);
    st.players.forEach((p, i) => {
      p.stats.sips = [3, 9, 0, 5][i];
      p.tokens = [2, 2, 0, 2][i]; // p2 staat laatste
    });
    const w = st.players[0];
    for (let i = 0; i < 10; i++) w.cards.push({ songId: `w${i}`, year: 2015, title: 't', artist: 'a' });
    sim.state = st;
    sim.intent('p0', 'skipTurn');
    expect(sim.state.phase).toBe('winner');
    return toPublic(sim.state);
  }
  it('meeste slokken bovenaan, met "bak" bij de verliezer', () => {
    expect(sipRows(ended(true)).map((r) => [r.player.id, r.sips, r.bak])).toEqual([
      ['p1', 9, false],
      ['p3', 5, false],
      ['p0', 3, false],
      ['p2', 0, true],
    ]);
  });
  it('B4: leeg met drankspel uit', () => {
    expect(sipRows(ended(false))).toEqual([]);
  });
});

describe('C: willekeurige beginner', () => {
  it('standaard begint de oudste kaart, zonder loting', () => {
    const sim = game(4, {});
    expect(sim.state.startIndex).toBe(oldestStartIndex(sim.state.players));
    expect(sim.state.dealInfo!.random).toBeUndefined();
    expect(sim.state.deadline! - sim.state.now).toBe(TIMES.deal);
  });

  it('de gelote speler heeft de eerste beurt en de rondes tellen vanaf hem', () => {
    const sim = game(3, { starter: 'random' });
    const id = sim.state.dealInfo!.playerId;
    expect(sim.state.dealInfo!.random).toBe(true);
    sim.until('turnStart');
    expect(sim.state.turn!.playerId).toBe(id);
    const order: string[] = [];
    while (sim.state.phase !== 'standings') {
      order.push(sim.state.turn!.playerId);
      sim.intent('p0', 'skipTurn');
    }
    expect(new Set(order).size).toBe(3);
    expect(sim.state.round).toBe(2);
    sim.until('turnStart');
    expect(sim.state.turn!.playerId).toBe(id);
  });

  it('loot met de seed: zelfde seed zelfde beginner, en iedereen komt ongeveer even vaak aan bod', () => {
    const count = [0, 0, 0, 0];
    for (let seed = 1; seed <= 2000; seed++) {
      const i = game(4, { starter: 'random' }, seed * 7919).state.startIndex;
      count[i]++;
    }
    for (const c of count) expect(c).toBeGreaterThan(400);
    expect(game(4, { starter: 'random' }, 5).state.startIndex).toBe(game(4, { starter: 'random' }, 5).state.startIndex);
  });

  it('herladen of pauze tijdens de loting: zelfde beginner, spel loopt door', () => {
    const sim = game(4, { starter: 'random' });
    const id = sim.state.dealInfo!.playerId;
    sim.advance(3000);
    sim.state = migrate(JSON.parse(JSON.stringify(sim.state)));
    sim.send({ type: 'resume' });
    expect(sim.state.phase).toBe('deal');
    expect(sim.state.deadline! - sim.state.now).toBe(TIMES.dealDraw);
    sim.advance(3000);
    sim.intent('p0', 'pause');
    sim.advance(60_000);
    expect(sim.state.phase).toBe('deal');
    sim.intent('p0', 'pause');
    expect(sim.state.dealInfo!.playerId).toBe(id);
    sim.until('turnStart');
    expect(sim.state.turn!.playerId).toBe(id);
  });

  it('wordt de gelote speler tijdens de loting verwijderd, dan klopt de naam op het scherm nog', () => {
    // Een seed waarbij niet de host wordt geloot (die kan zichzelf niet verwijderen).
    let sim = game(4, { starter: 'random' }, 1);
    for (let seed = 2; sim.state.startIndex === 0; seed++) sim = game(4, { starter: 'random' }, seed);
    sim.intent('p0', 'removePlayer', { target: sim.state.dealInfo!.playerId });
    const id = sim.state.dealInfo!.playerId;
    sim.until('turnStart');
    expect(sim.state.turn!.playerId).toBe(id);
  });

  it('C4: "Nog een potje" houdt de keuze en loot opnieuw', () => {
    const seen = new Set<string>();
    const sim = game(4, { starter: 'random', drinking: true, drinkLevel: 'veel' });
    for (let i = 0; i < 20; i++) {
      seen.add(sim.state.dealInfo!.playerId);
      const st = structuredClone(sim.state);
      st.phase = 'winner';
      st.winnerId = 'p0';
      sim.state = st;
      sim.intent('p0', 'rematch');
      expect(sim.state.phase).toBe('deal');
      expect(sim.state.dealInfo!.random).toBe(true);
      expect(sim.state.settings).toMatchObject({ starter: 'random', drinkLevel: 'veel' });
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('de loting op het scherm eindigt bij de beginner en past binnen de deeltijd', () => {
    for (const n of [2, 3, 10]) {
      expect(drawProgress(TIMES.dealDraw, n)).toBe(0);
      expect(drawProgress(1500, n)).toBe(1); // minstens 1,5 s de uitslag in beeld
      for (let w = 0; w < n; w++) {
        expect(drawIndex(1, w, n)).toBe(w);
        for (let p = 0; p <= 1; p += 0.05) expect(drawIndex(p, w, n)).toBeLessThan(n);
      }
    }
  });
});
