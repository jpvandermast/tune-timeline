// Ronde 03 (docs/r03-1-eisen.md): pauze met groot kaartje na de onthulling.
// Nep-speler + ?net=lokaal; telefoons zijn tabbladen van 390×844. Screenshots: docs/screenshots/r03/.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { apply, createGame } from '../src/game/engine';
import { PLAYER_COLORS, correctSlots } from '../src/game/rules';
import type { GameEvent, GameState, Settings, Song } from '../src/game/types';

const SHOTS = 'docs/screenshots/r03';
mkdirSync(SHOTS, { recursive: true });
type Tt = { __tt: () => unknown; __ttSet: (s: unknown) => void };
const tvState = (tv: Page) => tv.evaluate(() => (window as unknown as Tt).__tt()) as Promise<GameState>;
const setTv = (tv: Page, st: unknown) => tv.evaluate((x) => (window as unknown as Tt).__ttSet(x), st);
const room = (tv: Page) => tv.evaluate(() => JSON.parse(localStorage.getItem('tt:tv:current')!)) as Promise<{ code: string; chan: string }>;

async function openTv(context: BrowserContext, errors: string[]) {
  context.on('page', (p) => {
    // Trillen mag in Chrome pas na een tik; deze klaargezette telefoons zijn nog niet aangeraakt (echte wel: "Meedoen").
    p.on('console', (m) => m.type() === 'error' && !m.text().includes('navigator.vibrate because user') && errors.push(`${p.url()}: ${m.text()}`));
    p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
  });
  const tv = await context.newPage();
  await tv.setViewportSize({ width: 1920, height: 1080 });
  await tv.goto('/tv?nep=1&net=lokaal');
  await tv.getByTestId('begin').click();
  await expect(tv.getByTestId('roomcode')).toBeVisible();
  return tv;
}

async function phoneAs(context: BrowserContext, tv: Page, playerId: string) {
  const cur = await room(tv);
  const ph = await context.newPage();
  await ph.setViewportSize({ width: 390, height: 844 });
  await ph.goto(`/speel/${cur.code}?net=lokaal#${cur.chan}`);
  await ph.evaluate((c) => sessionStorage.setItem('tt:phone', JSON.stringify(c)), { ...cur, playerId, secret: 'x' });
  await ph.reload();
  return ph;
}

/** Langste titel en artiest uit de echte nummerlijst, samen op één kaartje. */
const REAL = JSON.parse(readFileSync('public/songs.json', 'utf8')) as Song[] | { songs: Song[] };
const LIST = Array.isArray(REAL) ? REAL : REAL.songs;
const longest = (k: 'title' | 'artist') => LIST.map((x) => x[k]).sort((a, b) => b.length - a.length)[0];
const SHORT = { title: 'Dancing Queen', artist: 'ABBA' };
const LONG = { title: longest('title'), artist: longest('artist') };
const NAMES = ['Maximiliaa', 'Annabella', 'Christophe', 'Jacqueline', 'Bartholome', 'Wilhelmina', 'Frederique', 'Konstantij', 'Gwendolyne', 'Alexandria'];

/** Speelt met de echte spelmotor een beurt tot aan de onthulling. p1 is aan de beurt, p0 is host. */
function scene(
  now: number,
  code: string,
  o: { n: number; settings?: Partial<Settings>; good: boolean; claim?: boolean; steals?: 'geen' | 'raak' | 'mis'; song: { title: string; artist: string } },
) {
  const songs = JSON.parse(readFileSync('public/songs-demo.json', 'utf8')) as Song[];
  let s = createGame({ code, songs, seed: 3, now, settings: { drinking: false, ...o.settings } });
  let i = 0;
  const ev = (e: Record<string, unknown>) => (s = apply(s, { now, secret: 'x', actionId: `r${++i}`, ...e } as unknown as GameEvent).state);
  NAMES.slice(0, o.n).forEach((name, k) =>
    ev({ type: 'join', playerId: `p${k}`, color: PLAYER_COLORS[k].hex, ...(o.settings?.teams ? { name: `Team ${name}`.slice(0, 14), members: [`${name}ab`, 'Willemijntje', 'Sebastiaanus'] } : { name }) }),
  );
  ev({ type: 'start', playerId: 'p0' });
  ev({ type: 'understood', playerId: 'p0' });
  s = apply(s, { type: 'tick', now: s.deadline! + 1 } as GameEvent).state;
  const st = structuredClone(s);
  st.turnIndex = 1;
  st.startIndex = 3 % o.n;
  st.turn!.playerId = 'p1';
  const a = st.players[1];
  for (const x of st.deck.splice(0, 7)) a.cards.push({ songId: x.id, year: x.year, title: x.title, artist: x.artist });
  a.cards.sort((x, y) => x.year - y.year);
  s = st;
  ev({ type: 'startSong', playerId: 'p1' });
  s.turn!.song = { ...s.turn!.song!, ...o.song };
  const years = s.players[1].cards.map((c) => c.year);
  const good = correctSlots(years, s.turn!.song!.year);
  const wrong = [...Array(years.length + 1).keys()].filter((g) => !good.includes(g));
  if (o.claim) ev({ type: 'claim', playerId: 'p1', on: true });
  const slot = o.good ? good[0] : wrong[0];
  ev({ type: 'pickSlot', playerId: 'p1', slot });
  ev({ type: 'lock', playerId: 'p1' });
  const free = [...(o.steals === 'raak' ? good : []), ...wrong].filter((g) => g !== slot);
  s.players.filter((p) => p.id !== 'p1').forEach((p, k) => (o.steals && o.steals !== 'geen' && free[k] !== undefined ? ev({ type: 'steal', playerId: p.id, slot: free[k] }) : ev({ type: 'pass', playerId: p.id })));
  if (s.phase === 'stealing') s = apply(s, { type: 'tick', now: s.deadline! + 1 } as GameEvent).state;
  expect(s.phase).toBe('reveal');
  return s;
}

let version = 1000;
/** Zet de status op de tv met een verse klok. */
async function show(tv: Page, s: GameState, ms: number | null = null) {
  const now = await tv.evaluate(() => Date.now());
  const deadline = ms !== null ? now + ms : s.deadline === null ? null : now + (s.deadline - s.now);
  await setTv(tv, { ...s, now, phaseStartedAt: now, deadline, notice: null, version: (version += 50) });
}

/** C1/C3: alles binnen beeld, niets over elkaar, niets afgekapt. */
async function tvOk(tv: Page) {
  const bad = await tv.evaluate(() => {
    const out: string[] = [];
    const t = document.querySelector('.tv')!.getBoundingClientRect();
    const q = (s: string) => [...document.querySelectorAll(s)];
    for (const e of q('.bigcard, .cpin, .dpill, .cpsteal, .bottombar, .waithost')) {
      const r = e.getBoundingClientRect();
      if (r.left < t.left || r.right > t.right + 1 || r.bottom > t.bottom + 1) out.push(`buiten beeld: ${e.className}`);
    }
    const parts = ['.bigcard', '.cpin', '.bottombar', '.chip'].flatMap((s) => q(s).map((e) => ({ s, r: e.getBoundingClientRect() })));
    for (const a of parts)
      for (const b of parts)
        if (a.s < b.s && a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`overlap: ${a.s} / ${b.s}`);
    const kids = q('.cpin > *').map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0);
    kids.forEach((a, i) => kids[i + 1] && a.bottom > kids[i + 1].top + 1 && out.push(`overlap in kolom ${i}`));
    const box = document.querySelector('.bigcard .bt')!.getBoundingClientRect();
    for (const e of q('.bigcard .bt b, .bigcard .bt span')) {
      const r = e.getBoundingClientRect();
      if (r.top < box.top - 1 || r.bottom > box.bottom + 1 || e.scrollWidth > e.clientWidth + 1) out.push(`afgekapt: ${e.textContent}`);
    }
    for (const e of q('.dpill, .cpsteal, .waittxt')) if (e.scrollWidth > e.clientWidth + 1) out.push(`afgekapt: ${e.textContent}`);
    return out;
  });
  expect(bad).toEqual([]);
}

async function phoneOk(ph: Page, song: { title: string; artist: string }) {
  const c = ph.getByTestId('groot-kaartje');
  await expect(c).toContainText(song.title);
  await expect(c).toContainText(song.artist);
  await expect(c.locator('.by')).toHaveText(/^\d{4}$/);
  const bad = await ph.evaluate(() => {
    const out: string[] = [];
    if (document.scrollingElement!.scrollWidth > 391) out.push('horizontale scroll');
    for (const e of document.querySelectorAll('.pbody, .pcp, .pbigcard, .pbigcard b, .pbigcard > span')) if (e.scrollWidth > e.clientWidth + 1) out.push(`te breed: ${e.className}`);
    const kids = [...document.querySelectorAll('.pcp > *')].map((e) => e.getBoundingClientRect());
    kids.forEach((a, i) => kids[i + 1] && a.bottom > kids[i + 1].top + 1 && out.push(`overlap ${i}`));
    const card = document.querySelector('.pbigcard')!.getBoundingClientRect();
    const act = document.querySelector('.pact')?.getBoundingClientRect();
    // Alle eigen slokken en uitdeelknoppen staan boven de onderbalk.
    for (const e of document.querySelectorAll('.pdrink, .pgive-btn')) if (e.getBoundingClientRect().bottom > act!.top + 1) out.push(`slok valt weg: ${e.textContent}`);
    if (card.top < 0 || card.bottom > (act?.top ?? innerHeight) + 1) out.push('kaartje niet helemaal in beeld');
    return out;
  });
  expect(bad).toEqual([]);
}

test('A + C: animatie, 10 s aftelling, alleen de host kan door, hostpauze, tv herladen, oordeel, tussenstand en winnaar', async ({ browser }) => {
  const context = await browser.newContext();
  const errors: string[] = [];
  const tv = await openTv(context, errors);
  const { code } = await room(tv);
  const base = await tv.evaluate(() => Date.now());

  // Gestolen kaart: eerst de bestaande animatie, dan pas het grote kaartje.
  const s = scene(base, code, { n: 4, good: false, steals: 'raak', song: SHORT });
  await show(tv, s);
  const t0 = Date.now();
  const host = await phoneAs(context, tv, 'p0');
  const act = await phoneAs(context, tv, 'p1');
  const other = await phoneAs(context, tv, 'p2');
  await show(tv, s);
  await expect(tv.locator('.flipwrap')).toBeVisible();
  await expect(tv.getByTestId('tv-kaartpauze')).toHaveCount(0);
  await expect(tv.locator('.flyx')).toBeVisible({ timeout: 4000 }); // vliegt naar de steler
  await expect(tv.getByTestId('tv-kaartpauze')).toBeVisible({ timeout: 5000 });
  expect(Date.now() - t0).toBeGreaterThan(3000);
  await expect(tv.getByTestId('tv-aftelling')).toContainText('Verder over');
  await expect(tv.getByTestId('tv-kaartpauze')).toContainText('GESTOLEN DOOR MAXIMILIAA');
  await tvOk(tv);
  for (const ph of [host, act, other]) await phoneOk(ph, SHORT);
  await expect(host.getByTestId('doorgaan')).toBeVisible();
  for (const ph of [act, other]) {
    await expect(ph.getByTestId('aftelling')).toContainText('Verder over');
    await expect(ph.getByTestId('doorgaan')).toHaveCount(0);
  }
  await tv.screenshot({ path: `${SHOTS}/01-tv-gestolen-aftelling.png` });
  await host.screenshot({ path: `${SHOTS}/02-telefoon-host-steler.png` });
  await act.screenshot({ path: `${SHOTS}/03-telefoon-speler-aan-de-beurt.png` });
  await other.screenshot({ path: `${SHOTS}/04-telefoon-andere-speler.png` });

  // A2: een gewone speler die toch "proceed" stuurt, wordt genegeerd.
  await other.evaluate(async (c) => {
    const x = JSON.parse(sessionStorage.getItem('tt:phone')!);
    const bc = new BroadcastChannel(`tt-local:tt:${c}:${x.chan}`);
    bc.postMessage({ event: 'intent', payload: { type: 'proceed', playerId: x.playerId, secret: x.secret, actionId: 'nep-1' } });
    await new Promise((r) => setTimeout(r, 300));
    bc.close();
  }, code);
  expect((await tvState(tv)).cardPause).toBe(true);

  // Hostpauze: blijft staan, gaat daarna verder met de rest van de tijd.
  await host.getByTestId('tandwiel').click();
  await host.getByTestId('pauze').click();
  await expect(tv.locator('[data-phase="paused"]')).toBeVisible();
  const rest = (await tvState(tv)).pausedRemaining!;
  await tv.waitForTimeout(1500);
  await host.getByTestId('tandwiel').click();
  await host.getByTestId('pauze').click();
  await expect(tv.getByTestId('tv-kaartpauze')).toBeVisible();
  const after = await tvState(tv);
  expect(after.deadline! - after.now).toBeLessThanOrEqual(rest);

  // Tv herladen: het kaartje blijft en telt weer af; daarna tikt de host Doorgaan.
  await tv.reload();
  await tv.getByTestId('begin').click();
  await expect(tv.getByTestId('tv-kaartpauze')).toBeVisible({ timeout: 10_000 });
  await expect(tv.getByTestId('tv-aftelling')).toBeVisible();
  await expect(host.getByTestId('doorgaan')).toBeEnabled({ timeout: 10_000 });
  await host.getByTestId('doorgaan').click();
  await expect.poll(async () => (await tvState(tv)).phase).toBe('turnStart');

  // A3: oordeel van de host, daarna 10 s die vanzelf aflopen; laatste beurt van de ronde → tussenstand.
  const c = scene(base, code, { n: 4, good: true, claim: true, song: LONG });
  const kijk = { id: 'kijk', secret: 'x', name: 'Kijker', color: PLAYER_COLORS[6].hex, online: true, joinedAt: base, guessesCorrect: 0 };
  await show(tv, { ...c, startIndex: 2, spectators: [kijk] }, 300);
  const kijker = await phoneAs(context, tv, 'kijk');
  await expect(host.getByTestId('goed')).toBeVisible({ timeout: 8000 });
  await expect(tv.getByTestId('tv-kaartpauze')).toHaveCount(0);
  await host.getByTestId('goed').click();
  await host.getByTestId('bevestigen').click();
  await expect(tv.getByTestId('tv-aftelling')).toBeVisible();
  const p0 = Date.now();
  await expect(tv.getByTestId('tv-oordeel-uitslag')).toContainText('Goedgekeurd');
  await expect(tv.getByTestId('tv-plaatsing')).toContainText('legde goed');
  await tvOk(tv);
  for (const ph of [host, act, other, kijker]) await phoneOk(ph, LONG);
  await expect(kijker.getByTestId('doorgaan')).toHaveCount(0);
  await tv.screenshot({ path: `${SHOTS}/05-tv-oordeel-lange-titel.png` });
  await kijker.screenshot({ path: `${SHOTS}/09-telefoon-toeschouwer.png` });
  await host.screenshot({ path: `${SHOTS}/06-telefoon-host-oordeel-lange-titel.png` });
  await other.screenshot({ path: `${SHOTS}/07-telefoon-speler-oordeel-lange-titel.png` });
  await expect.poll(async () => (await tvState(tv)).phase, { timeout: 13_000 }).toBe('standings');
  expect(Date.now() - p0).toBeGreaterThan(8500);

  // Winnende beurt, host weggevallen: eerst de pauze, dan vanzelf de winnaar.
  const w = scene(base, code, { n: 4, good: true, song: SHORT });
  await host.close();
  await show(tv, { ...w, settings: { ...w.settings, goal: w.players[1].cards.length as Settings['goal'] } }, 300);
  await expect(tv.getByTestId('tv-aftelling')).toBeVisible();
  await expect(tv.getByTestId('tv-kaartpauze')).toContainText('GOED!');
  await tv.screenshot({ path: `${SHOTS}/08-tv-winnende-kaart.png` });
  await expect(tv.locator('[data-phase="winner"]')).toBeVisible({ timeout: 13_000 });
  expect(errors).toEqual([]);
  await context.close();
});

for (const teams of [false, true]) {
  test(`B + C: 10 ${teams ? 'teams' : 'spelers'}, veel steals en slokken: wacht op Doorgaan, alles past`, async ({ browser }) => {
    const wie = teams ? '10-teams' : '10-spelers';
    const nr = (n: number) => String(n + (teams ? 20 : 10));
    const context = await browser.newContext();
    const errors: string[] = [];
    const tv = await openTv(context, errors);
    const { code } = await room(tv);
    const base = await tv.evaluate(() => Date.now());
    const settings: Partial<Settings> = { drinking: true, drinkLevel: 'extreem', teams };

    // Mis, iedereen steelt mis: de meeste slokken die tegelijk kunnen.
    const s = scene(base, code, { n: 10, settings, good: false, steals: 'mis', song: LONG });
    expect(s.drinks.length).toBeGreaterThanOrEqual(8);
    await show(tv, s, 300);
    await expect(tv.getByTestId('tv-wacht-doorgaan')).toBeVisible();
    await expect(tv.getByTestId('tv-aftelling')).toHaveCount(0);
    await tv.waitForTimeout(400);
    await tvOk(tv);
    await tv.screenshot({ path: `${SHOTS}/${nr(1)}-tv-mis-veel-slokken-${wie}.png` });
    const host = await phoneAs(context, tv, 'p0');
    const act = await phoneAs(context, tv, 'p1');
    await expect(host.getByTestId('doorgaan')).toBeVisible({ timeout: 15_000 });
    await expect(act.getByTestId('wacht-doorgaan')).toBeVisible({ timeout: 15_000 });
    await phoneOk(host, LONG);
    await phoneOk(act, LONG);
    await host.screenshot({ path: `${SHOTS}/${nr(2)}-telefoon-host-veel-slokken-${wie}.png` });
    await act.screenshot({ path: `${SHOTS}/${nr(3)}-telefoon-speler-slokken-${wie}.png` });

    // Gestolen: de steler (p0) deelt uit; de rest steelt mis.
    await show(tv, scene(base, code, { n: 10, settings, good: false, steals: 'raak', song: SHORT }), 300);
    await expect(tv.getByTestId('tv-kaartpauze')).toContainText('GESTOLEN');
    await tv.waitForTimeout(400);
    await tvOk(tv);
    await phoneOk(host, SHORT);
    await tv.screenshot({ path: `${SHOTS}/${nr(4)}-tv-gestolen-${wie}.png` });
    await host.screenshot({ path: `${SHOTS}/${nr(5)}-telefoon-host-deelt-uit-${wie}.png` });
    // B1: geen timer, ook na 11 s staat het kaartje er nog.
    await tv.waitForTimeout(11_000);
    expect(await tvState(tv)).toMatchObject({ phase: 'reveal', cardPause: true, waitProceed: true, deadline: null });
    await expect(tv.getByTestId('tv-groot-kaartje')).toBeVisible();
    // Ronde 04 (B1/B3): eerst uitdelen, hier met de noodknop op de tv; dan pas mag Doorgaan.
    await expect(tv.getByTestId('tv-doorgaan')).toBeDisabled();
    await tv.locator('[data-testid^="tv-geef-"]').first().click();
    // B2: na Doorgaan meteen de volgende beurt.
    await tv.getByTestId('tv-doorgaan').click();
    await expect.poll(async () => (await tvState(tv)).phase, { timeout: 1500 }).toBe('turnStart');

    // Zonder drankspel, met 10: aftelling past ook.
    await show(tv, scene(base, code, { n: 10, settings: { teams }, good: true, steals: 'mis', song: LONG }), 300);
    await expect(tv.getByTestId('tv-aftelling')).toBeVisible();
    await tv.waitForTimeout(400);
    await tvOk(tv);
    await phoneOk(act, LONG);
    await tv.screenshot({ path: `${SHOTS}/${nr(6)}-tv-goed-aftelling-${wie}.png` });
    await act.screenshot({ path: `${SHOTS}/${nr(7)}-telefoon-goed-${wie}.png` });
    expect(errors).toEqual([]);
    await context.close();
  });
}
