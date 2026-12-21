// Ronde 02 (docs/r02-1-eisen.md): drankniveaus, slokkenlijst en willekeurige beginner.
// Nep-speler + ?net=lokaal; telefoons zijn tabbladen van 390×844. Screenshots: docs/screenshots/r02/.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { apply, createGame } from '../src/game/engine';
import { PLAYER_COLORS } from '../src/game/rules';
import type { GameEvent, GameState, Settings, Song } from '../src/game/types';

const SHOTS = 'docs/screenshots/r02';
mkdirSync(SHOTS, { recursive: true });
const WATER = 'Water of overslaan mag altijd';

const tvState = (tv: Page) => tv.evaluate(() => (window as unknown as { __tt: () => unknown }).__tt()) as Promise<GameState>;
const setTv = (tv: Page, st: unknown) => tv.evaluate((x) => (window as unknown as { __ttSet: (s: unknown) => void }).__ttSet(x), st);
const room = (tv: Page) => tv.evaluate(() => JSON.parse(localStorage.getItem('tt:tv:current')!)) as Promise<{ code: string; chan: string }>;

function watchErrors(context: BrowserContext): string[] {
  const errors: string[] = [];
  context.on('page', (p) => {
    p.on('console', (m) => m.type() === 'error' && errors.push(`${p.url()}: ${m.text()}`));
    p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
  });
  return errors;
}

async function openTv(context: BrowserContext) {
  const tv = await context.newPage();
  await tv.setViewportSize({ width: 1920, height: 1080 });
  await tv.goto('/tv?nep=1&net=lokaal');
  await tv.getByTestId('begin').click();
  await expect(tv.getByTestId('roomcode')).toBeVisible();
  return tv;
}

async function joinPhone(context: BrowserContext, tv: Page, name: string) {
  const cur = await room(tv);
  const ph = await context.newPage();
  await ph.setViewportSize({ width: 390, height: 844 });
  await ph.goto(`/speel/${cur.code}?net=lokaal#${cur.chan}`);
  await ph.getByTestId('naam').fill(name);
  await expect(ph.getByTestId('meedoen')).toBeEnabled({ timeout: 10_000 });
  await ph.getByTestId('meedoen').click();
  await expect(ph.getByText(`Je zit erin, ${name}!`)).toBeVisible({ timeout: 10_000 });
  return ph;
}

/** Telefoon die een bestaande speler uit een klaargezette status is. */
async function phoneAs(context: BrowserContext, tv: Page, playerId: string) {
  const cur = await room(tv);
  const ph = await context.newPage();
  await ph.setViewportSize({ width: 390, height: 844 });
  await ph.goto(`/speel/${cur.code}?net=lokaal#${cur.chan}`);
  await ph.evaluate((c) => sessionStorage.setItem('tt:phone', JSON.stringify(c)), { ...cur, playerId, secret: 'x' });
  await ph.reload();
  return ph;
}

async function noHScroll(ph: Page) {
  expect(await ph.evaluate(() => document.scrollingElement!.scrollWidth)).toBeLessThanOrEqual(391);
  const wide = await ph.evaluate(() => [...document.querySelectorAll('.pbody, .full, .psips')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className));
  expect(wide).toEqual([]);
}

/** Geen afgekapte namen of teamleden in de slokkenlijst, niets buiten het kader. */
async function listComplete(p: Page) {
  const cut = await p.evaluate(() =>
    [...document.querySelectorAll('.siplist h3, .siprow b, .siprow small, .psip b, .psip small')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
  );
  expect(cut).toEqual([]);
}

/** Alles binnen het tv-podium en geen overlap tussen de genoemde blokken. */
async function tvFits(tv: Page, inside: string, apart: string[] = []) {
  const bad = await tv.evaluate(
    ({ inside, apart }) => {
      const t = document.querySelector('.tv')!.getBoundingClientRect();
      const out = [...document.querySelectorAll(inside)]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < t.left - 1 || r.right > t.right + 1 || r.bottom > t.bottom + 1 || r.top < t.top - 1;
        })
        .map((el) => `buiten beeld: ${el.className}`);
      const boxes = apart.flatMap((q) => [...document.querySelectorAll(q)].map((el) => ({ q, r: el.getBoundingClientRect() })));
      for (const a of boxes)
        for (const b of boxes)
          if (a.q < b.q && a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`overlap: ${a.q} / ${b.q}`);
      return out;
    },
    { inside, apart },
  );
  expect(bad).toEqual([]);
}

// ---------- klaargezette status met 10 spelers of teams ----------

const LONG = ['Maximiliaa', 'Annabella', 'Christophe', 'Jacqueline', 'Bartholome', 'Wilhelmina', 'Frederique', 'Konstantij', 'Gwendolyne', 'Alexandria'];

function ten(now: number, code: string, settings: Partial<Settings>): GameState {
  const songs = JSON.parse(readFileSync('public/songs-demo.json', 'utf8')) as Song[];
  let s = createGame({ code, songs, seed: 3, now, settings });
  LONG.forEach((name, i) => {
    const e = { type: 'join', now, playerId: `p${i}`, secret: 'x', actionId: `j${i}`, color: PLAYER_COLORS[i].hex };
    const team = settings.teams ? { name: `Team ${name}`.slice(0, 14), members: [`${name}ab`, 'Willemijntje', 'Sebastiaanus'] } : { name };
    s = apply(s, { ...e, ...team } as GameEvent).state;
  });
  return s;
}

/** Einde van het spel: p0 (host) wint, p9 en p8 delen de laatste plek (bak). */
function tenWinner(now: number, code: string, settings: Partial<Settings>): GameState {
  let s = ten(now, code, settings);
  const ev = (type: string, n: number) => (s = apply(s, { type, now, playerId: 'p0', secret: 'x', actionId: `e${n}` } as GameEvent).state);
  ev('start', 1);
  ev('understood', 2);
  s = apply(s, { type: 'tick', now: s.deadline! + 1 } as GameEvent).state;
  const st = structuredClone(s);
  st.players.forEach((p, i) => {
    p.stats = { correct: 3, oldestCorrect: 1958 + i, closestMiss: 1 + i, steals: i === 3 ? 4 : 0, guessesCorrect: i, sips: [4, 31, 18, 44, 9, 27, 12, 38, 22, 57][i] };
    p.tokens = i >= 8 ? 0 : 2;
    const n = i === 0 ? st.settings.goal : i >= 8 ? 1 : 2 + (i % 5);
    p.cards = st.deck.splice(0, n).map((x) => ({ songId: x.id, year: x.year, title: x.title, artist: x.artist }));
  });
  st.skipped = st.deck.slice(0, 4).map((x) => ({ songId: x.id, year: x.year, title: x.title, artist: x.artist }));
  s = apply(st, { type: 'skipTurn', now, playerId: 'p0', secret: 'x', actionId: 'e3' } as GameEvent).state;
  return { ...s, notice: null };
}

test('A + C: niveau kiezen, uitleg, loting, tv herladen, eerste beurt en opnieuw loten', async ({ browser }) => {
  const context = await browser.newContext();
  const errors = watchErrors(context);
  const tv = await openTv(context);
  const names = ['Josse', 'Daan', 'Mila', 'Sanne'];
  const phones: Page[] = [];
  for (const n of names) phones.push(await joinPhone(context, tv, n));
  const [host, daan] = phones;

  await expect(daan.getByTestId('drank-veel')).toHaveCount(0); // alleen de host kan kiezen
  await expect(tv.getByTestId('tv-drankniveau')).toHaveCount(0);
  for (const [id, naam, mis] of [
    ['medium', 'Medium', 'Mis 1 🍺'],
    ['veel', 'Veel', 'Mis 3 🍺'],
    ['extreem', 'Extreem', 'Mis 6 🍺'],
  ]) {
    await host.getByTestId(`drank-${id}`).click();
    await expect(tv.getByTestId('tv-drankniveau')).toContainText(naam);
    for (const p of [host, daan]) await expect(p.getByTestId('drank-uitleg')).toContainText(mis);
    await expect(tv.getByTestId('tv-water')).toHaveCount(id === 'extreem' ? 1 : 0);
    await expect(daan.getByTestId('water')).toHaveCount(id === 'extreem' ? 1 : 0);
  }
  await expect(tv.getByTestId('tv-water')).toContainText(WATER);
  await expect(host.getByTestId('begint-oudste')).toHaveClass('on');
  await host.getByTestId('begint-willekeurig').click();
  await expect(tv.getByTestId('tv-beginner')).toContainText('willekeurig');
  await expect(host.getByTestId('begint-willekeurig')).toHaveClass('on');
  await tv.screenshot({ path: `${SHOTS}/01-tv-lobby-extreem.png` });
  await host.getByTestId('begint-willekeurig').scrollIntoViewIfNeeded();
  await host.screenshot({ path: `${SHOTS}/02-telefoon-host-lobby.png` });
  await daan.screenshot({ path: `${SHOTS}/03-telefoon-speler-lobby.png` });
  await noHScroll(host);
  await noHScroll(daan);

  await host.getByTestId('start').click();
  await expect(tv.getByTestId('uitleg-drank')).toContainText('6 🍺');
  await expect(tv.getByTestId('tv-water')).toContainText(WATER);
  await expect(daan.getByTestId('uitleg-telefoon')).toContainText(WATER);
  await expect(daan.getByTestId('uitleg-telefoon')).toContainText('loot de tv wie begint');
  await tvFits(tv, '.ublok, .udr, .udlevel, .bottombar', ['.uitleg', '.udrink', '.tvclick', '.bottombar']);
  await tv.screenshot({ path: `${SHOTS}/04-tv-uitleg-extreem.png` });
  await daan.screenshot({ path: `${SHOTS}/05-telefoon-uitleg-extreem.png` });
  await noHScroll(daan);

  // ---- loting ----
  await host.getByTestId('begrepen').click();
  const loting = tv.getByTestId('loting');
  await expect(loting).toHaveAttribute('data-klaar', '0');
  await expect(daan.getByTestId('wie-begint')).toContainText('De tv loot wie begint');
  await expect(tv.locator('.drawname')).toBeVisible({ timeout: 5000 });
  await tv.waitForTimeout(500);
  await tv.screenshot({ path: `${SHOTS}/06-tv-loting-bezig.png` });
  await daan.screenshot({ path: `${SHOTS}/07-telefoon-loting-bezig.png` });
  const first = (await tvState(tv)).dealInfo!.playerId;
  // Tv herladen midden in de loting: zelfde beginner, het spel loopt door.
  await tv.reload();
  await tv.getByTestId('begin').click();
  await expect(loting).toHaveAttribute('data-klaar', '0');
  await expect(loting).toHaveAttribute('data-klaar', '1', { timeout: 6000 });
  let st = await tvState(tv);
  expect(st.dealInfo!.playerId).toBe(first);
  const naam = st.players.find((p) => p.id === first)!.name;
  await expect(loting).toContainText(`${naam} begint!`);
  await expect(tv.locator('.card.drawn')).toHaveCount(1);
  await tv.waitForTimeout(400);
  await tv.screenshot({ path: `${SHOTS}/08-tv-loting-klaar.png` });
  const starter = phones[names.indexOf(naam)];
  await expect(starter.getByTestId('wie-begint')).toContainText('jij begint!');
  await starter.screenshot({ path: `${SHOTS}/09-telefoon-beginner.png` });
  await expect.poll(async () => (await tvState(tv)).phase, { timeout: 10_000 }).toBe('turnStart');
  st = await tvState(tv);
  expect(st.turn!.playerId).toBe(first);
  expect(st.players[st.startIndex].id).toBe(first);

  // ---- C4: nog een potje: keuze blijft, opnieuw loten ----
  await setTv(tv, { ...st, phase: 'winner', winnerId: st.players[0].id, turn: null, deadline: null, version: st.version + 1 });
  await host.getByTestId('nog-een-potje').click();
  await expect(loting).toBeVisible();
  expect((await tvState(tv)).settings).toMatchObject({ starter: 'random', drinking: true, drinkLevel: 'extreem' });
  // Pauze tijdens de loting: daarna loopt het door met dezelfde beginner.
  const again = (await tvState(tv)).dealInfo!.playerId;
  await host.getByTestId('tandwiel').click();
  await host.getByTestId('pauze').click();
  await expect(tv.locator('[data-phase="paused"]')).toBeVisible();
  await tv.waitForTimeout(1500);
  await host.getByTestId('tandwiel').click();
  await host.getByTestId('pauze').click();
  await expect.poll(async () => (await tvState(tv)).phase, { timeout: 12_000 }).toBe('turnStart');
  expect((await tvState(tv)).turn!.playerId).toBe(again);
  expect(errors).toEqual([]);
  await context.close();
});

test('C: oudste kaart blijft standaard; minder beweging toont geen flitsende namen', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const errors = watchErrors(context);
  const tv = await openTv(context);
  const host = await joinPhone(context, tv, 'Josse');
  const daan = await joinPhone(context, tv, 'Daan');
  await host.getByTestId('start').click();
  await host.getByTestId('begrepen').click();
  await expect(tv.getByText('Oudste kaart:')).toBeVisible();
  await expect(tv.getByTestId('loting')).toHaveCount(0);
  await expect(daan.getByText(/oudste kaart/)).toBeVisible();
  const st = await tvState(tv);
  await setTv(tv, { ...st, phase: 'winner', winnerId: st.players[0].id, turn: null, deadline: null, settings: { ...st.settings, starter: 'random' }, version: st.version + 1 });
  await expect(host.getByTestId('slokkenlijst')).toHaveCount(0); // B4
  await host.getByTestId('nog-een-potje').click();
  const loting = tv.getByTestId('loting');
  await expect(loting).toHaveAttribute('data-klaar', '0');
  const seen = await tv.evaluate(async () => {
    const out = new Set<string>();
    for (;;) {
      const el = document.querySelector('[data-testid="loting"]')!;
      if (el.getAttribute('data-klaar') === '1') return [...out];
      out.add(el.textContent!);
      await new Promise((r) => setTimeout(r, 30));
    }
  });
  expect(seen).toEqual(['Wie begint?We loten zo de beginner…']);
  await expect(loting).toContainText('begint!');
  expect(errors).toEqual([]);
  await context.close();
});

for (const teams of [false, true]) {
  test(`B: slokkenlijst met 10 ${teams ? 'teams' : 'spelers'} op tv en telefoon`, async ({ browser }) => {
    const wie = teams ? '10-teams' : '10-spelers';
    const nr = (n: number) => String(n + (teams ? 10 : 0)).padStart(2, '0');
    const context = await browser.newContext();
    const errors = watchErrors(context);
    const tv = await openTv(context);
    const { code } = await room(tv);
    const now = await tv.evaluate(() => Date.now());
    const settings = { drinking: true, drinkLevel: 'extreem', starter: 'random', teams, goal: 10 } as const;

    // Lobby en uitleg met een volle kamer
    const lobby = ten(now, code, settings);
    await setTv(tv, { ...lobby, version: 100 });
    await expect(tv.getByTestId('tv-water')).toBeVisible();
    await tv.waitForTimeout(600); // pop-animatie van de stoelen
    await tvFits(tv, '.pill, .seat, .advice, .lobbyhint', ['.pill', '.lobbyhint', '.advice', '.seats']);
    await tv.screenshot({ path: `${SHOTS}/${nr(10)}-tv-lobby-${wie}.png` });
    await setTv(tv, { ...lobby, phase: 'explain', version: 101 });
    await expect(tv.getByTestId('uitleg-drank')).toBeVisible();
    await tvFits(tv, '.ublok, .udr, .udlevel, .bottombar', ['.uitleg', '.udrink', '.tvclick', '.bottombar']);
    await tv.screenshot({ path: `${SHOTS}/${nr(11)}-tv-uitleg-${wie}.png` });

    // Loting met 10
    const deal = apply(apply({ ...lobby, version: 102 }, { type: 'start', now, playerId: 'p0', secret: 'x', actionId: 'a' } as GameEvent).state, { type: 'understood', now, playerId: 'p0', secret: 'x', actionId: 'b' } as GameEvent).state;
    await setTv(tv, { ...deal, deadline: (await tv.evaluate(() => Date.now())) + 8000, version: 110 });
    await expect(tv.getByTestId('loting')).toHaveAttribute('data-klaar', '1', { timeout: 8000 });
    await tv.waitForTimeout(400);
    await tvFits(tv, '.dealcard, .dealcard .card, .bottombar', ['.phase', '.dealcard', '.bottombar']);
    await tv.screenshot({ path: `${SHOTS}/${nr(12)}-tv-loting-${wie}.png` });

    // Einde
    const end = tenWinner(now, code, settings);
    expect(end.phase).toBe('winner');
    expect(end.drinks.filter((d) => d.kind === 'bak').map((d) => d.playerId)).toEqual(['p8', 'p9']);
    const at = await tv.evaluate(() => Date.now());
    await setTv(tv, { ...end, phaseStartedAt: at - 9000, version: 200 });
    const list = tv.getByTestId('tv-slokkenlijst');
    await expect(list.locator('.siprow')).toHaveCount(10);
    await expect(list.locator('.siprow').first()).toContainText('57 + bak');
    await expect(list.locator('.siprow').last()).toContainText('4');
    if (teams) {
      await expect(list).toContainText('per teamlid');
      await expect(list.locator('.siprow').first()).toContainText('Willemijntje, Sebastiaanus');
    }
    await tvFits(tv, '.rk, .siplist, .siprow, .prize, .skipped, .ovhost', ['.ranks', '.siplist', '.prizes']);
    await listComplete(tv);
    await tv.screenshot({ path: `${SHOTS}/${nr(13)}-tv-eindoverzicht-${wie}.png` });

    for (const [id, naam, n] of [
      ['p0', 'host-winnaar', 14],
      ['p9', 'bak', 15],
      ['p4', 'speler', 16],
    ] as const) {
      const ph = await phoneAs(context, tv, id);
      const l = ph.getByTestId('slokkenlijst');
      await expect(l.locator('.psip')).toHaveCount(10, { timeout: 15_000 });
      await expect(l.locator('.psip').first()).toContainText('57 + bak');
      await expect(l.locator('.psip.me')).toHaveCount(1);
      await expect(ph.getByTestId('slokken-ik')).toContainText(teams ? 'jullie' : 'jij');
      await noHScroll(ph);
      await listComplete(ph);
      await ph.screenshot({ path: `${SHOTS}/${nr(n)}-telefoon-einde-${naam}-${wie}.png` });
      // De hele lijst past op 390×844, boven de knoppen van de host.
      const box = (await l.boundingBox())!;
      const knop = id === 'p0' ? (await ph.getByTestId('nog-een-potje').boundingBox())!.y : 844;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(knop);
      await ph.close();
    }

    // B4: drankspel uit → geen lijst
    await setTv(tv, { ...end, phaseStartedAt: at - 9000, settings: { ...end.settings, drinking: false }, drinks: [], version: 300 });
    await expect(tv.getByTestId('eindoverzicht')).toBeVisible();
    await expect(tv.getByTestId('tv-slokkenlijst')).toHaveCount(0);
    expect(errors).toEqual([]);
    await context.close();
  });
}
