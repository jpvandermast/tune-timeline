// Ronde 01 (docs/r01-1-eisen.md): de host beoordeelt titel + artiest en tikt "Doorgaan" bij slokken.
// Nep-speler + ?net=lokaal; telefoons zijn tabbladen van 390×844. Screenshots: docs/screenshots/r01/.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { apply, createGame } from '../src/game/engine';
import { PLAYER_COLORS, correctSlots } from '../src/game/rules';
import type { GameEvent, GameState as FullState, Song } from '../src/game/types';

const SHOTS = 'docs/screenshots/r01';
mkdirSync(SHOTS, { recursive: true });

interface TvState {
  code: string;
  phase: string;
  paused: boolean;
  hostId: string;
  waitProceed: boolean;
  deadline: number | null;
  turnIndex: number;
  startIndex: number;
  version: number;
  players: { id: string; name: string; secret: string; tokens: number; cards: { songId: string; year: number }[] }[];
  turn: { playerId: string; claim: boolean; song: { id: string; year: number } | null } | null;
  reveal: { correct: boolean; stolenBy: string | null } | null;
  objection: { open: boolean; verdict: boolean | null; result: { ok: boolean } | null; extra: { playerId: string; verdict: boolean | null; ok: boolean | null } | null } | null;
  drinks: { kind: string; playerId: string | null; reason: string }[];
}

const tvState = (tv: Page) => tv.evaluate(() => (window as unknown as { __tt: () => unknown }).__tt()) as Promise<TvState>;
const setTv = (tv: Page, st: unknown) => tv.evaluate((x) => (window as unknown as { __ttSet: (s: unknown) => void }).__ttSet(x), st);

function slotFor(years: number[], y: number, correct: boolean): number {
  for (let s = 0; s <= years.length; s++) {
    const l = s > 0 ? years[s - 1] : -Infinity;
    const r = s < years.length ? years[s] : Infinity;
    if ((y >= l && y <= r) === correct) return s;
  }
  return 0;
}

/** Console-fouten van alle tabbladen verzamelen (eis: 0 console-errors). */
function watchErrors(context: BrowserContext): string[] {
  const errors: string[] = [];
  const attach = (p: Page) => {
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(`${p.url()}: ${m.text()}`);
    });
    p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
  };
  context.on('page', attach);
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
  const cur = await tv.evaluate(() => JSON.parse(localStorage.getItem('tt:tv:current')!));
  const ph = await context.newPage();
  await ph.setViewportSize({ width: 390, height: 844 });
  await ph.goto(`/speel/${cur.code}?net=lokaal#${cur.chan}`);
  await ph.getByTestId('naam').fill(name);
  await expect(ph.getByTestId('meedoen')).toBeEnabled({ timeout: 10_000 });
  await ph.getByTestId('meedoen').click();
  await expect(ph.getByText(`Je zit erin, ${name}!`)).toBeVisible({ timeout: 10_000 });
  return ph;
}

async function noHScroll(ph: Page) {
  const w = await ph.evaluate(() => document.scrollingElement!.scrollWidth);
  expect(w).toBeLessThanOrEqual(391);
}

/** Zet bij de beurtstart een bepaalde speler aan de beurt; `lastOfRound` = na deze beurt komt de tussenstand. */
async function forceTurn(tv: Page, name: string, lastOfRound = false) {
  await expect.poll(async () => (await tvState(tv)).phase, { timeout: 15_000 }).toBe('turnStart');
  const st = await tvState(tv);
  const idx = st.players.findIndex((p) => p.name === name);
  const now = await tv.evaluate(() => Date.now());
  await setTv(tv, {
    ...st,
    turnIndex: idx,
    // De ronde begint bij startIndex: is dat de volgende speler, dan komt na deze beurt de tussenstand.
    startIndex: (idx + (lastOfRound ? 1 : 2)) % st.players.length,
    turn: { ...st.turn, playerId: st.players[idx].id, waiting: false },
    deadline: now + 6000,
    version: st.version + 1,
  });
}

/** Speel een beurt: nummer starten, (claim), goede of foute plek, vastzetten, iedereen past. */
async function playTurn(tv: Page, phones: Page[], names: string[], opts: { correct: boolean; claim: boolean }) {
  let st = await tvState(tv);
  const activeName = st.players.find((p) => p.id === st.turn!.playerId)!.name;
  const active = phones[names.indexOf(activeName)];
  const others = phones.filter((p) => p !== active);
  await active.getByTestId('start-nummer').click();
  await expect.poll(async () => (await tvState(tv)).turn?.song?.year ?? null).not.toBeNull();
  st = await tvState(tv);
  if (opts.claim) {
    await active.getByTestId('claim').click();
    await expect.poll(async () => (await tvState(tv)).turn?.claim).toBe(true);
  }
  const years = st.players.find((p) => p.id === st.turn!.playerId)!.cards.map((c) => c.year);
  await active.getByTestId(`gap-${slotFor(years, st.turn!.song!.year, opts.correct)}`).click();
  await active.getByTestId('vastzetten').click();
  for (const o of others) await o.getByTestId('pas').click({ timeout: 3000 }).catch(() => {});
  await expect.poll(async () => (await tvState(tv)).phase, { timeout: 15_000 }).toMatch(/reveal|objection/);
  return { active, activeName, others };
}

test('Original + drankspel: host beoordeelt, wisselt, bevestigt, Doorgaan, tv-noodknop, tussenstand, pauze en herverbinden', async ({ browser }) => {
  const context = await browser.newContext();
  const errors = watchErrors(context);
  const tv = await openTv(context);
  const names = ['Josse', 'Daan', 'Mila'];
  const phones: Page[] = [];
  for (const n of names) phones.push(await joinPhone(context, tv, n));
  const [host, daan, mila] = phones;
  await host.getByTestId('drank-medium').click();
  await expect.poll(async () => (await tvState(tv)).players.length).toBe(3);
  await host.getByTestId('start').click();
  await host.getByTestId('begrepen').click();

  // ---- Beurt 1 (Daan): claim, goed gelegd. Host kiest Goed → Fout → Goed (wisselen) en bevestigt ----
  await forceTurn(tv, 'Daan');
  const t0 = (await tvState(tv)).players.find((p) => p.name === 'Daan')!.tokens;
  await playTurn(tv, phones, names, { correct: true, claim: true });
  await expect(tv.locator('[data-phase="objection"]')).toBeVisible({ timeout: 10_000 });
  // Geen stemknoppen voor spelers; Daan en Mila wachten op Josse.
  await expect(mila.getByTestId('oordeel-wacht')).toContainText('Wachten tot Josse');
  await expect(daan.getByTestId('oordeel-wacht')).toBeVisible();
  await expect(mila.getByTestId('fout')).toHaveCount(0);
  await expect(mila.getByTestId('goed')).toHaveCount(0);
  await expect(host.getByTestId('oordeel')).toBeVisible();
  await expect(host.getByTestId('bevestigen')).toBeDisabled();
  await host.screenshot({ path: `${SHOTS}/01-telefoon-host-oordeel.png` });
  await mila.screenshot({ path: `${SHOTS}/02-telefoon-speler-wacht-op-oordeel.png` });
  await tv.screenshot({ path: `${SHOTS}/03-tv-wacht-op-oordeel.png` });
  await noHScroll(host);
  await noHScroll(mila);
  // Geen timer: na 8 s staat het oordeel nog open.
  await tv.waitForTimeout(8000);
  expect((await tvState(tv)).objection!.open).toBe(true);
  await host.getByTestId('goed').click();
  await expect.poll(async () => (await tvState(tv)).objection!.verdict).toBe(true);
  await host.getByTestId('fout').click();
  await expect.poll(async () => (await tvState(tv)).objection!.verdict).toBe(false);
  await expect(tv.getByTestId('tv-oordeel')).toContainText('Fout');
  await host.screenshot({ path: `${SHOTS}/04-telefoon-host-fout-gekozen.png` });
  await host.getByTestId('goed').click();
  await expect.poll(async () => (await tvState(tv)).objection!.verdict).toBe(true);
  expect((await tvState(tv)).objection!.result).toBeNull(); // kiezen telt nog niet
  await host.getByTestId('bevestigen').click();
  await expect.poll(async () => (await tvState(tv)).objection?.result?.ok).toBe(true);
  let st = await tvState(tv);
  expect(st.players.find((p) => p.name === 'Daan')!.tokens).toBe(t0 + 1); // token erbij
  // Slokken (Perfecte beurt: Daan deelt uit) → wachten op uitdelen en Doorgaan (ronde 04: B1/B2/B3)
  expect(st.waitProceed).toBe(true);
  expect(st.deadline).toBeNull();
  await expect(tv.getByTestId('tv-wacht-doorgaan')).toContainText('Daan');
  await expect(host.getByTestId('doorgaan')).toBeDisabled();
  await expect(host.getByTestId('host-uitdelen')).toContainText('Daan deelt 2 slokken uit');
  await expect(mila.getByTestId('wacht-doorgaan')).toContainText('Wachten tot Daan uitdeelt');
  await expect(daan.getByTestId('telefoon-drank')).toContainText('Deel 2 slokken uit');
  await tv.screenshot({ path: `${SHOTS}/05-tv-goedgekeurd-wacht-op-doorgaan.png` });
  await host.screenshot({ path: `${SHOTS}/06-telefoon-host-doorgaan.png` });
  await mila.screenshot({ path: `${SHOTS}/07-telefoon-speler-wacht-op-doorgaan.png` });
  await noHScroll(host);

  // C2: Mila stuurt zelf "Doorgaan" en "Bevestigen" via het kanaal → genegeerd.
  await mila.evaluate(async (code) => {
    const sess = JSON.parse(sessionStorage.getItem('tt:phone')!);
    const bc = new BroadcastChannel(`tt-local:tt:${code}:${sess.chan}`);
    for (const type of ['proceed', 'confirmJudge']) bc.postMessage({ event: 'intent', payload: { type, playerId: sess.playerId, secret: sess.secret, actionId: `nep-${type}-${Date.now()}` } });
    await new Promise((r) => setTimeout(r, 300));
    bc.close();
  }, st.code);
  await tv.waitForTimeout(1500);
  st = await tvState(tv);
  expect(st.phase).toBe('objection');
  expect(st.waitProceed).toBe(true);
  // Daan deelt nog uit tijdens het wachten (mag).
  await daan.getByTestId('geef-slok-Mila').click();
  await expect(tv.getByTestId('tv-drank')).toContainText('Mila: 2 slokken');
  await host.getByTestId('doorgaan').click();
  await expect.poll(async () => (await tvState(tv)).phase).toBe('turnStart');

  // ---- Beurt 2 (Mila): claim, fout gelegd. Host Fout + Bevestigen: geen token, slok. Tv-noodknop "Doorgaan" ----
  await forceTurn(tv, 'Mila');
  const m0 = (await tvState(tv)).players.find((p) => p.name === 'Mila')!.tokens;
  await playTurn(tv, phones, names, { correct: false, claim: true });
  await expect(tv.locator('[data-phase="objection"]')).toBeVisible({ timeout: 10_000 });
  await expect(tv.getByTestId('tv-drank')).toContainText('Mis!'); // slokken van de onthulling blijven staan
  await host.getByTestId('fout').click();
  await host.getByTestId('bevestigen').click();
  await expect.poll(async () => (await tvState(tv)).objection?.result?.ok).toBe(false);
  st = await tvState(tv);
  expect(st.players.find((p) => p.name === 'Mila')!.tokens).toBe(m0);
  expect(st.drinks.some((d) => d.reason === 'Titel/artiest fout!')).toBe(true);
  await expect(mila.getByTestId('telefoon-drank')).toContainText('Titel/artiest fout!');
  await tv.screenshot({ path: `${SHOTS}/08-tv-afgekeurd-slok-wacht.png` });
  await mila.screenshot({ path: `${SHOTS}/09-telefoon-afgekeurd-slok.png` });
  await tv.getByTestId('tv-doorgaan').click(); // noodknop op de tv
  await expect.poll(async () => (await tvState(tv)).phase).toBe('turnStart');

  // ---- Beurt 3 (Josse, de host zelf, laatste van de ronde): beoordeelt zijn eigen beurt ----
  await forceTurn(tv, 'Josse', true);
  const j0 = (await tvState(tv)).players.find((p) => p.name === 'Josse')!.tokens;
  await playTurn(tv, phones, names, { correct: true, claim: true });
  await expect(host.getByTestId('oordeel')).toBeVisible({ timeout: 10_000 });
  await expect(host.getByTestId('oordeel')).toContainText('Had jij titel + artiest goed?');
  await host.screenshot({ path: `${SHOTS}/10-telefoon-host-eigen-beurt.png` });
  await host.getByTestId('goed').click();
  await host.getByTestId('bevestigen').click();
  await expect.poll(async () => (await tvState(tv)).objection?.result?.ok).toBe(true);
  expect((await tvState(tv)).players.find((p) => p.name === 'Josse')!.tokens).toBe(Math.min(5, j0 + 1));
  await host.getByTestId('geef-slok-Daan').click();
  await host.getByTestId('doorgaan').click();

  // ---- Tussenstand met "Laatste plek"/"Gelijke stand": wacht op Doorgaan ----
  await expect.poll(async () => (await tvState(tv)).phase).toBe('standings');
  st = await tvState(tv);
  expect(st.waitProceed).toBe(true);
  expect(st.drinks.some((d) => /Laatste plek|Gelijke stand/.test(d.reason))).toBe(true);
  await expect(tv.getByTestId('tv-wacht-doorgaan')).toBeVisible();
  await tv.screenshot({ path: `${SHOTS}/11-tv-tussenstand-wacht.png` });
  await host.screenshot({ path: `${SHOTS}/12-telefoon-host-tussenstand-doorgaan.png` });
  await daan.screenshot({ path: `${SHOTS}/13-telefoon-speler-tussenstand-wacht.png` });
  await noHScroll(daan);

  // Pauze tijdens het wachten: na hervatten wacht het nog steeds.
  await host.getByTestId('tandwiel').click();
  await host.getByTestId('pauze').click();
  await expect(tv.locator('[data-phase="paused"]')).toBeVisible();
  await host.getByTestId('tandwiel').click();
  await host.getByTestId('pauze').click();
  await expect(tv.locator('[data-phase="standings"]')).toBeVisible();
  expect((await tvState(tv)).waitProceed).toBe(true);

  // Telefoon herladen (herverbinden): ziet nog steeds het wachten.
  await daan.reload();
  await expect(daan.getByTestId('wacht-doorgaan')).toBeVisible({ timeout: 15_000 });

  // Tv herladen ("Muziek hervatten"): het wachten blijft, geen timer.
  await tv.reload();
  await tv.getByTestId('begin').click();
  await expect(tv.locator('[data-phase="standings"]')).toBeVisible({ timeout: 10_000 });
  await expect(tv.getByTestId('tv-wacht-doorgaan')).toBeVisible();
  await tv.waitForTimeout(7000); // langer dan de oude 6 s
  st = await tvState(tv);
  expect(st.phase).toBe('standings');
  expect(st.deadline).toBeNull();
  await tv.screenshot({ path: `${SHOTS}/14-tv-na-herladen-nog-wachten.png` });
  await expect(host.getByTestId('doorgaan')).toBeVisible({ timeout: 10_000 });
  await host.getByTestId('doorgaan').click();
  await expect.poll(async () => (await tvState(tv)).phase).toBe('turnStart');

  // ---- Beurt 4: drankspel aan maar geen slokken (goed, geen claim) → gaat vanzelf door ----
  await playTurn(tv, phones, names, { correct: true, claim: false });
  await expect.poll(async () => (await tvState(tv)).phase, { timeout: 20_000 }).toMatch(/turnStart|standings/);
  expect((await tvState(tv)).waitProceed).toBe(false);

  expect(errors).toEqual([]);
  await context.close();
});

test('Pro met goede steler: host beoordeelt twee rijen en bevestigt één keer', async ({ browser }) => {
  const context = await browser.newContext();
  const errors = watchErrors(context);
  const tv = await openTv(context);
  const names = ['Josse', 'Daan', 'Mila'];
  const phones: Page[] = [];
  for (const n of names) phones.push(await joinPhone(context, tv, n));
  const [host, daan, mila] = phones;
  await host.getByRole('button', { name: 'Pro', exact: true }).click();
  await expect.poll(async () => (await tvState(tv)).players.every((p) => p.tokens === 5)).toBe(true);
  await host.getByTestId('start').click();
  await host.getByTestId('begrepen').click();
  await forceTurn(tv, 'Daan');
  await daan.getByTestId('start-nummer').click();
  await expect.poll(async () => (await tvState(tv)).turn?.song?.year ?? null).not.toBeNull();
  let st = await tvState(tv);
  const daanCards = st.players.find((p) => p.name === 'Daan')!.cards.length;
  const years = st.players.find((p) => p.name === 'Daan')!.cards.map((c) => c.year);
  const slot = slotFor(years, st.turn!.song!.year, true);
  await daan.getByTestId(`gap-${slot}`).click();
  await daan.getByTestId('vastzetten').click();
  // Mila steelt op dezelfde (goede) plek; Josse past.
  await expect(mila.getByTestId('steelweergave')).toBeVisible();
  await mila.getByTestId(`steal-gap-${slot}`).click();
  await mila.getByTestId('steel').click();
  await host.getByTestId('pas').click({ timeout: 5000 }).catch(() => {});
  await expect(tv.locator('[data-phase="objection"]')).toBeVisible({ timeout: 15_000 });
  st = await tvState(tv);
  expect(st.objection!.extra!.playerId).toBe(st.players.find((p) => p.name === 'Mila')!.id);
  await expect(host.getByTestId('goed-Daan')).toBeVisible();
  await expect(host.getByTestId('goed-Mila')).toBeVisible();
  await expect(daan.getByTestId('oordeel-wacht')).toBeVisible();
  await host.getByTestId('goed-Daan').click();
  await expect(host.getByTestId('bevestigen')).toBeDisabled(); // tweede rij nog niet gekozen
  await host.getByTestId('fout-Mila').click();
  await expect(host.getByTestId('bevestigen')).toBeEnabled();
  await expect(tv.getByTestId('tv-oordeel')).toContainText('Mila');
  await host.screenshot({ path: `${SHOTS}/15-telefoon-host-pro-twee-rijen.png` });
  await tv.screenshot({ path: `${SHOTS}/16-tv-pro-twee-rijen.png` });
  await noHScroll(host);
  await host.getByTestId('bevestigen').click();
  await expect.poll(async () => (await tvState(tv)).objection?.open).toBe(false);
  st = await tvState(tv);
  expect(st.reveal!.correct).toBe(true);
  expect(st.objection!.extra!.ok).toBe(false);
  expect(st.players.find((p) => p.name === 'Daan')!.cards).toHaveLength(daanCards + 1); // Daan houdt de kaart
  await expect(daan.getByTestId('oordeel-uitslag')).toContainText('De kaart is voor jou!');
  await tv.screenshot({ path: `${SHOTS}/17-tv-pro-uitslag.png` });
  // Drankspel uit: 10 s uitslag (ronde 03), dan vanzelf door.
  expect(st.waitProceed).toBe(false);
  await expect.poll(async () => (await tvState(tv)).phase, { timeout: 15_000 }).toMatch(/turnStart|standings/);
  expect(errors).toEqual([]);
  await context.close();
});

test('tv-noodknoppen: Goed/Fout en Bevestigen vanaf de tv als de host weg is', async ({ browser }) => {
  const context = await browser.newContext();
  const errors = watchErrors(context);
  const tv = await openTv(context);
  const names = ['Josse', 'Daan', 'Mila'];
  const phones: Page[] = [];
  for (const n of names) phones.push(await joinPhone(context, tv, n));
  const [host] = phones;
  await host.getByTestId('start').click();
  await host.getByTestId('begrepen').click();
  await forceTurn(tv, 'Daan');
  const d0 = (await tvState(tv)).players.find((p) => p.name === 'Daan')!.tokens;
  await playTurn(tv, phones, names, { correct: true, claim: true });
  await expect(tv.locator('[data-phase="objection"]')).toBeVisible({ timeout: 10_000 });
  await host.close(); // host valt weg
  await tv.getByTestId('tv-fout').click();
  await expect.poll(async () => (await tvState(tv)).objection!.verdict).toBe(false);
  await tv.getByTestId('tv-goed').click();
  await expect.poll(async () => (await tvState(tv)).objection!.verdict).toBe(true);
  await tv.screenshot({ path: `${SHOTS}/18-tv-noodknop-oordeel.png` });
  await tv.getByTestId('tv-bevestigen').click();
  await expect.poll(async () => (await tvState(tv)).objection?.result?.ok).toBe(true);
  expect((await tvState(tv)).players.find((p) => p.name === 'Daan')!.tokens).toBe(d0 + 1);
  await expect.poll(async () => (await tvState(tv)).phase, { timeout: 15_000 }).toMatch(/turnStart|standings/);
  expect(errors).toEqual([]);
  await context.close();
});

// ---------- D3: 10 spelers met lange namen, twee rijen en veel slokken ----------

const LONG = ['Maximiliaan', 'Annabella', 'Christophe', 'Jacqueline', 'Bartholome', 'Wilhelmina', 'Frederique', 'Konstantijn', 'Gwendolyne', 'Alexandria'].map((n) =>
  n.slice(0, 10),
);

function tenPlayersObjection(now: number, code: string): { open: FullState; result: FullState } {
  const songs = JSON.parse(readFileSync('public/songs-demo.json', 'utf8')) as Song[];
  let s = createGame({ code, songs, seed: 3, now, settings: { drinking: true, level: 'pro' } });
  let n = 0;
  const ev = (e: Record<string, unknown>) => (s = apply(s, { now, actionId: `x${++n}`, secret: 'x', ...e } as GameEvent).state);
  LONG.forEach((nm, i) => ev({ type: 'join', playerId: `p${i}`, name: nm, color: PLAYER_COLORS[i].hex }));
  ev({ type: 'start', playerId: 'p0' });
  ev({ type: 'understood', playerId: 'p0' });
  s = apply(s, { type: 'tick', now: s.deadline! + 1 } as GameEvent).state; // beurtstart
  const active = s.turn!.playerId;
  // Actieve speler krijgt 8 kaarten, zodat er genoeg steelplekken zijn.
  const st = structuredClone(s);
  const a = st.players.find((p) => p.id === active)!;
  for (const song of st.deck.splice(0, 7)) a.cards.push({ songId: song.id, year: song.year, title: song.title, artist: song.artist });
  a.cards.sort((x, y) => x.year - y.year);
  s = st;
  ev({ type: 'startSong', playerId: active });
  const years = s.players.find((p) => p.id === active)!.cards.map((c) => c.year);
  const good = correctSlots(years, s.turn!.song!.year);
  const wrong = [...Array(years.length + 1).keys()].filter((g) => !good.includes(g));
  ev({ type: 'pickSlot', playerId: active, slot: good[0] });
  ev({ type: 'lock', playerId: active });
  const others = s.players.filter((p) => p.id !== active).map((p) => p.id);
  ev({ type: 'steal', playerId: others[0], slot: good[0] }); // goede steler → tweede rij
  others.slice(1).forEach((id, i) => (wrong[i] !== undefined ? ev({ type: 'steal', playerId: id, slot: wrong[i] }) : ev({ type: 'pass', playerId: id })));
  s = apply(s, { type: 'tick', now: (s.deadline ?? now) + 1 } as GameEvent).state; // reveal → objection
  if (s.phase === 'reveal') s = apply(s, { type: 'tick', now: s.deadline! + 1 } as GameEvent).state;
  const open = structuredClone(s);
  ev({ type: 'judge', playerId: 'p0', ok: false });
  ev({ type: 'judge', playerId: 'p0', ok: false, target: others[0] });
  ev({ type: 'confirmJudge', playerId: 'p0' });
  return { open, result: s };
}

test('10 spelers met lange namen: oordeel met twee rijen en veel slokken past op tv en telefoon', async ({ browser }) => {
  const context = await browser.newContext();
  const errors = watchErrors(context);
  const tv = await openTv(context);
  const cur = await tv.evaluate(() => JSON.parse(localStorage.getItem('tt:tv:current')!));
  const now = await tv.evaluate(() => Date.now());
  const { open, result } = tenPlayersObjection(now, cur.code);
  expect(open.phase).toBe('objection');
  expect(open.objection!.extra).not.toBeNull();
  expect(result.waitProceed).toBe(true);
  expect(result.drinks.length).toBeGreaterThanOrEqual(6);
  const ph = await context.newPage();
  await ph.setViewportSize({ width: 390, height: 844 });
  await ph.goto(`/speel/${cur.code}?net=lokaal#${cur.chan}`);
  await ph.evaluate((c) => sessionStorage.setItem('tt:phone', JSON.stringify({ code: c.code, chan: c.chan, playerId: 'p0', secret: 'x' })), cur);
  await setTv(tv, { ...open, version: open.version + 100 });
  await ph.reload();
  await expect(ph.getByTestId('oordeel')).toBeVisible({ timeout: 15_000 });
  await expect(tv.getByTestId('tv-oordeel')).toBeVisible();
  await noHScroll(ph);
  await ph.screenshot({ path: `${SHOTS}/19-telefoon-10-spelers-twee-rijen.png` });
  await tv.screenshot({ path: `${SHOTS}/20-tv-10-spelers-twee-rijen.png` });
  await setTv(tv, { ...result, version: result.version + 200 });
  await expect(ph.getByTestId('doorgaan')).toBeVisible({ timeout: 10_000 });
  await expect(tv.getByTestId('tv-wacht-doorgaan')).toBeVisible();
  await noHScroll(ph);
  // Doorgaan-knop blijft zichtbaar binnen het scherm, ook met veel slokken.
  const box = await ph.getByTestId('doorgaan').boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  // Niets buiten het tv-podium.
  const overflow = await tv.evaluate(() => {
    const t = document.querySelector('.tv')!.getBoundingClientRect();
    return [...document.querySelectorAll('.chip, .dpill, .bottombar, .waithost')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.left < t.left - 1 || r.right > t.right + 1 || r.bottom > t.bottom + 1;
      })
      .map((el) => el.className);
  });
  expect(overflow).toEqual([]);
  await ph.screenshot({ path: `${SHOTS}/21-telefoon-10-spelers-doorgaan.png` });
  await tv.screenshot({ path: `${SHOTS}/22-tv-10-spelers-veel-slokken.png` });
  expect(errors).toEqual([]);
  await context.close();
});
