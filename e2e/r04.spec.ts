// Ronde 04 (docs/r04-1-eisen.md): slokken kloppen altijd (E1–E6) en naam aanpassen in de lobby (A1–A5).
// Nep-speler + ?net=lokaal&snel=1; telefoons zijn tabbladen van 390×844. Screenshots: docs/screenshots/r04/.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { apply, createGame } from '../src/game/engine';
import { PLAYER_COLORS } from '../src/game/rules';
import type { GameEvent, GameState, Song } from '../src/game/types';

const SHOTS = 'docs/screenshots/r04';
mkdirSync(SHOTS, { recursive: true });

interface MiniState {
  code: string;
  phase: string;
  hostId: string;
  waitProceed: boolean;
  cardPause: boolean;
  players: { id: string; name: string; cards: { year: number }[]; tokens: number }[];
  turn: { playerId: string; song: { year: number } | null } | null;
  objection: { open: boolean; extra: { playerId: string } | null } | null;
}

/** Alleen om te weten wie aan de beurt is en welke plek goed of fout is (nooit voor slokken!). */
const tvMini = (tv: Page) => tv.evaluate(() => (window as unknown as { __tt: () => unknown }).__tt()) as Promise<MiniState>;

function slotFor(years: number[], y: number, correct: boolean): number {
  for (let s = 0; s <= years.length; s++) {
    const l = s > 0 ? years[s - 1] : -Infinity;
    const r = s < years.length ? years[s] : Infinity;
    if ((y >= l && y <= r) === correct) return s;
  }
  return 0;
}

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
  await tv.goto('/tv?nep=1&net=lokaal&snel=1');
  await tv.getByTestId('begin').click();
  await expect(tv.getByTestId('roomcode')).toBeVisible();
  return tv;
}

async function joinPhone(context: BrowserContext, tv: Page, name: string, members?: string[]) {
  const cur = await tv.evaluate(() => JSON.parse(localStorage.getItem('tt:tv:current')!));
  const ph = await context.newPage();
  await ph.setViewportSize({ width: 390, height: 844 });
  await ph.goto(`/speel/${cur.code}?net=lokaal#${cur.chan}`);
  await ph.getByTestId('naam').fill(name);
  if (members) {
    for (let i = 0; i < members.length; i++) {
      await ph.getByPlaceholder(`Speler ${i + 1}`).fill(members[i]);
    }
  }
  await expect(ph.getByTestId('meedoen')).toBeEnabled({ timeout: 10_000 });
  await ph.getByTestId('meedoen').click();
  await expect(ph.getByText(`Je zit erin, ${name}!`)).toBeVisible({ timeout: 10_000 });
  return ph;
}

async function noHScroll(ph: Page, maxWidth = 391) {
  const w = await ph.evaluate(() => document.scrollingElement!.scrollWidth);
  expect(w).toBeLessThanOrEqual(maxWidth);
}

interface ScreenEntry {
  player: string; // naam, of 'ALL'
  sips: number;
  reason: string;
  source: 'drink' | 'all' | 'give';
}

/** Leest de uitleg-aantallen van het scherm (E4). */
async function readExplainAmounts(ph: Page): Promise<Record<string, { amount: number; thiefGives?: number }>> {
  await expect(ph.locator('[data-testid="drank-uitleg"].legend > div').first()).toBeVisible({ timeout: 10_000 });
  const rows = await ph.locator('[data-testid="drank-uitleg"].legend > div').evaluateAll((els) =>
    els.map((el) => {
      const spans = el.querySelectorAll(':scope > span');
      const label = spans[1]?.childNodes[0]?.textContent?.trim() ?? '';
      const when = spans[1]?.querySelector('small')?.textContent?.trim() ?? '';
      const amtText = spans[2]?.textContent?.trim() ?? '';
      return { label, when, amtText };
    }),
  );
  const out: Record<string, { amount: number; thiefGives?: number }> = {};
  for (const r of rows) {
    const m = r.amtText.match(/\d+/);
    if (!m) continue;
    const thief = r.when.match(/deelt (\d+) uit/);
    out[r.label] = { amount: Number(m[0]), ...(thief ? { thiefGives: Number(thief[1]) } : {}) };
  }
  return out;
}

/** Leest de zichtbare slokken op de tv (alleen DOM-tekst, nooit __tt().drinks). */
async function readTvDrinks(tv: Page, playerNames: string[]): Promise<ScreenEntry[]> {
  const pills = await tv.locator('[data-testid="tv-drank"] .dpill').evaluateAll((els) =>
    els.map((el) => ({
      cls: el.className,
      head: el.querySelector('b')?.textContent?.trim() ?? '',
      sub: el.querySelector('span:not(.dic)')?.textContent?.trim() ?? '',
    })),
  );
  const entries: ScreenEntry[] = [];
  for (const p of pills) {
    const numMatch = p.head.match(/(\d+)\s+slok/);
    if (!numMatch) continue;
    const sips = Number(numMatch[1]);
    if (p.cls.includes('all')) {
      entries.push({ player: 'ALL', sips, reason: p.sub, source: 'all' });
    } else if (p.cls.includes('given')) {
      const who = playerNames.find((n) => p.head.includes(n));
      if (who) entries.push({ player: who, sips, reason: p.sub, source: 'give' });
    } else if (p.cls.includes('drink')) {
      const who = playerNames.find((n) => p.head.includes(n));
      if (who) entries.push({ player: who, sips, reason: p.sub, source: 'drink' });
    } else if (p.cls.includes('give')) {
      throw new Error(`Open uitdeelbeurt gevonden vlak vóór Doorgaan: ${p.head}`);
    }
  }
  return entries;
}

/** Leest de zichtbare slokken op een telefoon (alleen DOM-tekst). */
async function readPhoneSips(ph: Page): Promise<number> {
  const cards = await ph.locator('[data-testid="telefoon-drank"] .pdrink').evaluateAll((els) =>
    els.map((el) => ({
      cls: el.className,
      head: el.querySelector('.pdrink-h')?.textContent?.trim() ?? '',
    })),
  );
  let total = 0;
  for (const c of cards) {
    if (c.cls.includes('take') || c.cls.includes('all')) {
      const m = c.head.match(/(\d+)\s+slok/);
      if (m) total += Number(m[1]);
    }
  }
  return total;
}

/** Vergelijkt tv-scherm met alle telefoons en werkt de onafhankelijke teller bij. */
async function countScreen(
  tv: Page,
  phones: Record<string, Page>,
  names: string[],
  expected: Record<string, number>,
  explain: Record<string, { amount: number; thiefGives?: number }>,
  seenReasons: Set<string>,
): Promise<ScreenEntry[]> {
  const entries = await readTvDrinks(tv, names);
  const perPlayer: Record<string, number> = Object.fromEntries(names.map((n) => [n, 0]));
  for (const e of entries) {
    if (e.player === 'ALL') {
      for (const n of names) perPlayer[n] += e.sips;
    } else {
      perPlayer[e.player] += e.sips;
    }
    // E4: controleer het aantal tegen het uitleg-scherm
    if (e.reason.startsWith('Mis & gestolen')) {
      expect(e.sips).toBe(explain['Gestolen'].amount);
      seenReasons.add('Gestolen');
    } else if (e.reason.startsWith('Mis!')) {
      expect(e.sips).toBe(explain['Mis'].amount);
      seenReasons.add('Mis');
    } else if (e.reason.startsWith('Niemand goed')) {
      expect(e.sips).toBe(explain['Niemand goed'].amount);
      seenReasons.add('Niemand goed');
    } else if (e.reason.startsWith('Mislukte steal')) {
      expect(e.sips).toBe(explain['Foute steal'].amount);
      seenReasons.add('Foute steal');
    } else if (e.reason.startsWith('Titel/artiest fout')) {
      expect(e.sips).toBe(explain['Titel fout'].amount);
      seenReasons.add('Titel fout');
    } else if (e.reason.startsWith('Laatste plek')) {
      expect(e.sips).toBe(explain['Laatste'].amount);
      seenReasons.add('Laatste');
    } else if (e.reason.startsWith('Gelijke stand')) {
      expect(e.sips).toBe(explain['Gelijke stand'].amount);
      seenReasons.add('Gelijke stand');
    } else if (e.source === 'give') {
      // Uitgedeelde slokken: óf Perfect óf Gestolen-uitdelen
      const okAmt = e.sips === explain['Perfect'].amount || e.sips === explain['Gestolen'].thiefGives;
      expect(okAmt).toBe(true);
      if (e.sips === explain['Perfect'].amount) seenReasons.add('Perfect');
    }
  }
  // Vergelijk met wat elke telefoon toont (wacht tot de 250 ms broadcast op elke telefoon binnen is)!
  for (const n of names) {
    await expect
      .poll(() => readPhoneSips(phones[n]), { timeout: 5000, message: `Telefoon van ${n} moet gelijk zijn aan tv` })
      .toBe(perPlayer[n]);
    expected[n] += perPlayer[n];
  }
  return entries;
}

/** Leest de eindlijst van de tv. */
async function readTvEndList(tv: Page): Promise<Record<string, number>> {
  const rows = await tv.locator('[data-testid="tv-slokkenlijst"] .siprow').evaluateAll((els) =>
    els.map((el) => ({
      name: el.querySelector('.who b')?.textContent?.trim() ?? '',
      val: Number((el.querySelector(':scope > span')?.textContent ?? '').match(/\d+/)?.[0] ?? -1),
    })),
  );
  return Object.fromEntries(rows.map((r) => [r.name, r.val]));
}

/** Leest de eindlijst van een telefoon. */
async function readPhoneEndList(ph: Page): Promise<Record<string, number>> {
  const rows = await ph.locator('[data-testid="slokkenlijst"] .psip').evaluateAll((els) =>
    els.map((el) => {
      const b = el.querySelector('.who b');
      // Strip " · jij" / " · jullie" uit <em>
      const name = (b?.childNodes[0]?.textContent ?? '').trim();
      const val = Number((el.querySelector(':scope > span')?.textContent ?? '').match(/\d+/)?.[0] ?? -1);
      return { name, val };
    }),
  );
  return Object.fromEntries(rows.map((r) => [r.name, r.val]));
}

interface TurnPlan {
  correct: boolean;
  claim?: boolean;
  judgeOk?: boolean;
  stealBy?: { name: string; correct: boolean; judgeOk?: boolean }[];
  giveMode?: 'player' | 'host' | 'tv';
  flipClaim?: boolean;
  flipVerdictAtCard?: boolean;
  flipVerdictInStandings?: boolean;
  shotRole?: boolean;
}

/** Speelt één beurt volledig via knoppen op tv en telefoons. */
async function runTurn(
  tv: Page,
  phones: Record<string, Page>,
  names: string[],
  hostName: string,
  plan: TurnPlan,
  expected: Record<string, number>,
  explain: Record<string, { amount: number; thiefGives?: number }>,
  seenReasons: Set<string>,
  seenGiveModes: Set<string>,
) {
  const host = phones[hostName];
  // Wacht op placing (beurtstart loopt snel af door snel=1)
  await expect.poll(async () => (await tvMini(tv)).phase, { timeout: 20_000 }).toBe('placing');
  const st = await tvMini(tv);
  const activePl = st.players.find((p) => p.id === st.turn!.playerId)!;
  const activePh = phones[activePl.name];
  const years = activePl.cards.map((c) => c.year);
  const songYear = st.turn!.song!.year;
  const slot = slotFor(years, songYear, plan.correct);

  await activePh.getByTestId(`gap-${slot}`).click();
  if (plan.claim) {
    const sw = activePh.getByTestId('claim');
    if ((await sw.getAttribute('aria-pressed')) !== 'true') await sw.click();
  }
  await activePh.getByTestId('vastzetten').click();

  // Steelvenster (indien van toepassing)
  await expect.poll(async () => (await tvMini(tv)).phase, { timeout: 10_000 }).not.toBe('placing');
  if ((await tvMini(tv)).phase === 'stealing') {
    const usedSlots = new Set<number>();
    for (const stPlan of plan.stealBy ?? []) {
      const ph = phones[stPlan.name];
      if (stPlan.name === activePl.name) continue;
      let sSlot = slotFor(years, songYear, stPlan.correct);
      if (sSlot === slot || usedSlots.has(sSlot)) {
        // Kies een andere geldige plek
        for (let cand = 0; cand <= years.length; cand++) {
          if (cand === slot || usedSlots.has(cand)) continue;
          const ok = (cand === 0 || songYear >= years[cand - 1]) && (cand === years.length || songYear <= years[cand]);
          if (ok === stPlan.correct) {
            sSlot = cand;
            break;
          }
        }
      }
      usedSlots.add(sSlot);
      await ph.getByTestId(`steal-gap-${sSlot}`).click();
      await ph.getByTestId('steel').click();
    }
    // Overige spelers passen
    for (const n of names) {
      if (n === activePl.name || (plan.stealBy ?? []).some((x) => x.name === n)) continue;
      const pas = phones[n].getByTestId('pas');
      if (await pas.isVisible().catch(() => false)) await pas.click().catch(() => {});
    }
  }

  // Wacht op groot kaartje of open oordeel
  await expect
    .poll(
      async () => {
        const s = await tvMini(tv);
        if (s.phase === 'objection' && s.objection?.open) return 'judge';
        if (s.cardPause) return 'pause';
        if (s.phase === 'winner') return 'winner';
        return s.phase;
      },
      { timeout: 20_000 },
    )
    .toMatch(/^(judge|pause|winner)$/);

  let cur = await tvMini(tv);
  if (cur.phase === 'winner') return;

  if (cur.phase === 'objection' && cur.objection?.open) {
    if (cur.objection.extra) {
      const mainPl = cur.players.find((p) => p.id === cur.turn?.playerId) ?? cur.players[0];
      const extraPl = cur.players.find((p) => p.id === cur.objection!.extra!.playerId)!;
      const extraPlan = (plan.stealBy ?? []).find((x) => x.name === extraPl.name);
      await host.getByTestId(`${plan.judgeOk !== false ? 'goed' : 'fout'}-${mainPl.name}`).click();
      await host.getByTestId(`${extraPlan?.judgeOk ? 'goed' : 'fout'}-${extraPl.name}`).click();
    } else {
      await host.getByTestId(plan.judgeOk !== false ? 'goed' : 'fout').click();
    }
    await host.getByTestId('bevestigen').click();
    await expect.poll(async () => (await tvMini(tv)).cardPause, { timeout: 10_000 }).toBe(true);
  }

  // Helper om eventueel open uitdeelbeurten af te handelen
  const handleGive = async (mode: 'player' | 'host' | 'tv', takeShots = false) => {
    const tvGiveBtn = tv.locator('[data-testid^="tv-geef-"]').first();
    if (!(await tvGiveBtn.isVisible().catch(() => false))) return;
    // B1: Doorgaan is grijs en disabled!
    await expect(host.getByTestId('doorgaan')).toBeDisabled();
    await expect(host.getByTestId('doorgaan')).toContainText('Eerst nog uitdelen');
    await expect(tv.getByTestId('tv-doorgaan')).toBeDisabled();

    if (takeShots) {
      await host.screenshot({ path: `${SHOTS}/02-telefoon-host-uitdelen.png` });
      await tv.screenshot({ path: `${SHOTS}/05-tv-uitdelen.png` });
      const giverPh = Object.values(phones).find(async () => true);
      void giverPh;
      for (const n of names) {
        if (await phones[n].locator('[data-testid^="geef-slok-"]').first().isVisible().catch(() => false)) {
          await phones[n].screenshot({ path: `${SHOTS}/03-telefoon-uitdeler.png` });
        } else if (n !== hostName) {
          await phones[n].screenshot({ path: `${SHOTS}/04-telefoon-ander-wacht.png` });
        }
      }
    }

    if (mode === 'tv') {
      await tvGiveBtn.click();
      seenGiveModes.add('tv');
    } else if (mode === 'host') {
      const hostBtn = host.locator('[data-testid^="host-geef-"]').first();
      if (await hostBtn.isVisible().catch(() => false)) {
        await hostBtn.click();
        seenGiveModes.add('host');
      } else {
        // Host is zelf uitdeler: gebruik eigen geef-slok
        await host.locator('[data-testid^="geef-slok-"]').first().click();
        seenGiveModes.add('player');
      }
    } else {
      for (const n of names) {
        const btn = phones[n].locator('[data-testid^="geef-slok-"]').first();
        if (await btn.isVisible().catch(() => false)) {
          await btn.click();
          seenGiveModes.add('player');
          break;
        }
      }
    }
    await expect(host.getByTestId('doorgaan')).toBeEnabled({ timeout: 10_000 });
  };

  await handleGive(plan.giveMode ?? 'player', plan.shotRole);

  if (plan.flipClaim) {
    await host.getByTestId('tandwiel').click();
    await host.getByRole('button', { name: /Titel \+ artiest omdraaien/ }).click();
    await handleGive(plan.giveMode ?? 'host', false);
  }

  if (plan.flipVerdictAtCard) {
    await host.getByTestId('tandwiel').click();
    await host.getByRole('button', { name: /Uitslag omdraaien/ }).click();
    await handleGive(plan.giveMode ?? 'tv', false);
  }

  // Lees het scherm vlak vóór Doorgaan en tel op in de eigen lijst (E2)
  const turnEntries = await countScreen(tv, phones, names, expected, explain, seenReasons);

  // Klik Doorgaan (of wacht als er geen slokken waren)
  const goBtn = host.getByTestId('doorgaan');
  if (await goBtn.isVisible().catch(() => false)) {
    await goBtn.click();
  }

  await expect.poll(async () => (await tvMini(tv)).phase, { timeout: 15_000 }).toMatch(/^(turnStart|standings|winner)$/);

  // Tussenstand afhandelen
  if ((await tvMini(tv)).phase === 'standings') {
    if (plan.flipVerdictInStandings) {
      // Streep eerst onze eigen beurtregels "Mis!", "Niemand goed!" en "Perfecte beurt" van deze beurt door
      for (const e of turnEntries) {
        if (e.reason.startsWith('Mis!') || e.reason.startsWith('Niemand goed') || e.source === 'give') {
          if (e.player === 'ALL') {
            for (const n of names) expected[n] -= e.sips;
          } else {
            expected[e.player] -= e.sips;
          }
        }
      }
      await host.getByTestId('tandwiel').click();
      await host.getByRole('button', { name: /Uitslag omdraaien/ }).click();
      await handleGive('tv', false);
    }
    await countScreen(tv, phones, names, expected, explain, seenReasons);
    const goSt = host.getByTestId('doorgaan');
    if (await goSt.isVisible().catch(() => false)) await goSt.click();
    await expect.poll(async () => (await tvMini(tv)).phase, { timeout: 15_000 }).toMatch(/^(turnStart|winner)$/);
  }
}

const summaryRows: { game: string; name: string; expected: number; tvEnd: number; phoneEnd: number; diff: number }[] = [];
const allSeenReasons = new Set<string>();
const allSeenGiveModes = new Set<string>();

test.describe.serial('Ronde 04 — E1–E6: 4 echte potjes + lobby aanpassen + 10 teams', () => {
  test('Potje 1: 2 teams, Medium, Original (incl. lobby aanpassen A1–A5 en B6 vanzelf naar ander)', async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext();
    const errors = watchErrors(context);
    const tv = await openTv(context);
    const host = await joinPhone(context, tv, 'Josse');
    await host.getByTestId('teams-aan').click();
    await host.getByTestId('drank-medium').click();
    await host.locator('.seg button', { hasText: /^6$/ }).click();
    const p2 = await joinPhone(context, tv, 'Kookabura', ['Sem', 'Bram', '']);

    // A1: Aanpassen alleen bij eigen regel
    await expect(host.getByTestId('aanpassen')).toHaveCount(1);
    await expect(p2.getByTestId('aanpassen')).toHaveCount(1);

    // A2, A3, A4: lege naam, dubbele naam, teamleden invullen en weer weghalen, kleur wijzigen
    await host.getByTestId('aanpassen').click();
    await host.getByTestId('bewerk-lid-0').fill('Josse');
    await host.getByTestId('bewerk-lid-1').fill('Tim');
    await host.screenshot({ path: `${SHOTS}/01-telefoon-lobby-aanpassen.png` });
    await noHScroll(host);
    await host.getByTestId('bewerk-naam').fill('   ');
    await host.getByTestId('bewerk-opslaan').click();
    await expect(host.getByTestId('bewerk-fout')).toHaveText('Vul een naam in.');
    await host.getByTestId('bewerk-naam').fill('kookabura');
    await host.getByTestId('bewerk-opslaan').click();
    await expect(host.getByTestId('bewerk-fout')).toHaveText('Die naam is al gekozen. Kies een andere.');
    // Bezette kleur is disabled
    await expect(host.getByTestId('bewerk-kleur-mandarijn')).toBeDisabled();
    // Wijzig naam, vul teamleden in, kies kleur turkoois
    await host.getByTestId('bewerk-naam').fill('Team Josse');
    await host.getByTestId('bewerk-kleur-turkoois').click();
    await host.getByTestId('bewerk-opslaan').click();
    await expect(host.getByText('Je zit erin, Team Josse!')).toBeVisible();
    await expect(p2.getByTestId('spelerslijst')).toContainText('Tim');
    // A3: haal Tim weer weg
    await host.getByTestId('aanpassen').click();
    await host.getByTestId('bewerk-lid-1').fill('');
    await host.getByTestId('bewerk-opslaan').click();
    await expect(p2.getByTestId('spelerslijst')).toContainText('Team Josse');
    await expect(p2.getByTestId('spelerslijst')).not.toContainText('Tim');
    await expect(tv.locator('.seats')).toContainText('Team Josse');

    // Start → uitleg (E4 + screenshots)
    await host.getByTestId('start').click();
    await expect(host.getByTestId('drank-uitleg')).toBeVisible();
    await expect(host.getByTestId('uitleg-telefoon')).not.toContainText('Water of overslaan');
    await expect(tv.getByTestId('uitleg-drank')).not.toContainText('Water of overslaan');
    const explain = await readExplainAmounts(host);
    await host.screenshot({ path: `${SHOTS}/06-telefoon-uitleg.png` });
    await tv.screenshot({ path: `${SHOTS}/07-tv-uitleg.png` });
    await noHScroll(host);
    await host.getByTestId('begrepen').click();

    const names = ['Team Josse', 'Kookabura'];
    const phones: Record<string, Page> = { 'Team Josse': host, Kookabura: p2 };
    const expected: Record<string, number> = { 'Team Josse': 0, Kookabura: 0 };

    // Beurt 1: Mis + Niemand goed; Beurt 2: Mis + Titel fout → Gelijke stand!
    // Beurt 3: Perfecte beurt (vanzelf naar de ander, B6!)
    const script: TurnPlan[] = [
      { correct: false },
      { correct: false, claim: true, judgeOk: false },
      { correct: true, claim: true, judgeOk: true },
    ];
    let idx = 0;
    while ((await tvMini(tv)).phase !== 'winner') {
      await runTurn(tv, phones, names, 'Team Josse', script[idx++] ?? { correct: true }, expected, explain, allSeenReasons, allSeenGiveModes);
    }

    // C4 + E2: eindlijst op tv en telefoons vergelijken
    await expect(host.getByTestId('slokkenlijst')).toContainText('zoveel nam ieder teamlid');
    await expect(tv.getByTestId('tv-slokkenlijst')).toBeVisible({ timeout: 15_000 });
    await expect(tv.getByTestId('tv-slokkenlijst')).toContainText('zoveel nam ieder teamlid');
    await host.screenshot({ path: `${SHOTS}/08-telefoon-eindlijst.png` });
    await tv.screenshot({ path: `${SHOTS}/09-tv-eindlijst.png` });

    const tvEnd = await readTvEndList(tv);
    for (const n of names) {
      const phEnd = await readPhoneEndList(phones[n]);
      expect(tvEnd[n]).toBe(expected[n]);
      expect(phEnd[n]).toBe(expected[n]);
      summaryRows.push({ game: 'Potje 1 (2 teams, Medium, Original)', name: n, expected: expected[n], tvEnd: tvEnd[n], phoneEnd: phEnd[n], diff: tvEnd[n] - expected[n] });
    }
    expect(errors).toEqual([]);
    await context.close();
  });

  test('Potje 2: 3 teams, Veel, Original (Gestolen speler, Foute steal, Perfect host, flipClaim)', async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext();
    const errors = watchErrors(context);
    const tv = await openTv(context);
    const host = await joinPhone(context, tv, 'Josse');
    await host.getByTestId('teams-aan').click();
    await host.getByTestId('drank-veel').click();
    await host.locator('.seg button', { hasText: /^6$/ }).click();
    const p2 = await joinPhone(context, tv, 'Kookabura', ['Sem', 'Bram']);
    const p3 = await joinPhone(context, tv, 'De Hits', ['Eva', 'Noor']);

    await host.getByTestId('start').click();
    const explain = await readExplainAmounts(host);
    await host.getByTestId('begrepen').click();

    const names = ['Josse', 'Kookabura', 'De Hits'];
    const phones: Record<string, Page> = { Josse: host, Kookabura: p2, 'De Hits': p3 };
    const expected: Record<string, number> = { Josse: 0, Kookabura: 0, 'De Hits': 0 };

    // Beurt 1: mis + 1 goede steal (speler deelt uit) + 1 foute steal
    // Beurt 2: perfecte beurt via flipClaim (fout -> goed), host deelt uit (+ screenshots uitdelen!)
    let idx = 0;
    while ((await tvMini(tv)).phase !== 'winner') {
      await expect.poll(async () => (await tvMini(tv)).phase, { timeout: 20_000 }).toMatch(/^(placing|winner)$/);
      if ((await tvMini(tv)).phase === 'winner') break;
      const cur = await tvMini(tv);
      const activeName = cur.players.find((p) => p.id === cur.turn!.playerId)!.name;
      const others = names.filter((n) => n !== activeName);
      let plan: TurnPlan = { correct: true };
      if (idx === 0) {
        // Mis + goede steal (speler deelt uit)
        plan = {
          correct: false,
          stealBy: [{ name: others[0], correct: true }],
          giveMode: 'player',
        };
      } else if (idx === 1) {
        // Goed + foute steal + perfecte beurt via flipClaim (fout -> goed), host deelt uit
        plan = {
          correct: true,
          claim: true,
          judgeOk: false,
          flipClaim: true,
          stealBy: [{ name: others[0], correct: false }],
          giveMode: 'host',
          shotRole: activeName !== 'Josse',
        };
      } else if (idx === 2 && activeName !== 'Josse') {
        plan = { correct: true, claim: true, judgeOk: true, giveMode: 'host', shotRole: true };
      }
      idx++;
      await runTurn(tv, phones, names, 'Josse', plan, expected, explain, allSeenReasons, allSeenGiveModes);
    }

    await expect(tv.getByTestId('tv-slokkenlijst')).toBeVisible({ timeout: 15_000 });
    const tvEnd = await readTvEndList(tv);
    for (const n of names) {
      const phEnd = await readPhoneEndList(phones[n]);
      expect(tvEnd[n]).toBe(expected[n]);
      expect(phEnd[n]).toBe(expected[n]);
      summaryRows.push({ game: 'Potje 2 (3 teams, Veel, Original)', name: n, expected: expected[n], tvEnd: tvEnd[n], phoneEnd: phEnd[n], diff: tvEnd[n] - expected[n] });
    }
    expect(errors).toEqual([]);
    await context.close();
  });

  test('Potje 3: 4 losse spelers, Extreem, Original (Gestolen tv, Laatste, flipVerdict kaartje & tussenstand)', async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext();
    const errors = watchErrors(context);
    const tv = await openTv(context);
    const host = await joinPhone(context, tv, 'Anna');
    await host.getByTestId('drank-extreem').click();
    await host.locator('.seg button', { hasText: /^6$/ }).click();
    const p2 = await joinPhone(context, tv, 'Bram');
    const p3 = await joinPhone(context, tv, 'Celine');
    const p4 = await joinPhone(context, tv, 'Daan');

    await host.getByTestId('start').click();
    const explain = await readExplainAmounts(host);
    await host.getByTestId('begrepen').click();

    const names = ['Anna', 'Bram', 'Celine', 'Daan'];
    const phones: Record<string, Page> = { Anna: host, Bram: p2, Celine: p3, Daan: p4 };
    const expected: Record<string, number> = { Anna: 0, Bram: 0, Celine: 0, Daan: 0 };

    let idx = 0;
    while ((await tvMini(tv)).phase !== 'winner') {
      await expect.poll(async () => (await tvMini(tv)).phase, { timeout: 20_000 }).toMatch(/^(placing|winner)$/);
      if ((await tvMini(tv)).phase === 'winner') break;
      const cur = await tvMini(tv);
      const activeName = cur.players.find((p) => p.id === cur.turn!.playerId)!.name;
      const others = names.filter((n) => n !== activeName);
      let plan: TurnPlan = { correct: true };
      if (idx === 0) {
        // Gestolen, uitdelen vanaf de tv!
        plan = { correct: false, stealBy: [{ name: others[0], correct: true }], giveMode: 'tv' };
      } else if (idx === 1) {
        // Mis, daarna omgedraaid naar goed bij het grote kaartje!
        plan = { correct: false, flipVerdictAtCard: true };
      } else if (idx === 3) {
        // Laatste van ronde 1: mis → in tussenstand omdraaien naar goed!
        plan = { correct: false, flipVerdictInStandings: true };
      }
      idx++;
      await runTurn(tv, phones, names, 'Anna', plan, expected, explain, allSeenReasons, allSeenGiveModes);
    }

    // C4: zonder teams staat "zoveel nam ieder teamlid" er NIET
    await expect(host.getByTestId('slokkenlijst')).not.toContainText('zoveel nam ieder teamlid');
    await expect(tv.getByTestId('tv-slokkenlijst')).toBeVisible({ timeout: 15_000 });
    await expect(tv.getByTestId('tv-slokkenlijst')).not.toContainText('zoveel nam ieder teamlid');

    const tvEnd = await readTvEndList(tv);
    for (const n of names) {
      const phEnd = await readPhoneEndList(phones[n]);
      expect(tvEnd[n]).toBe(expected[n]);
      expect(phEnd[n]).toBe(expected[n]);
      summaryRows.push({ game: 'Potje 3 (4 spelers, Extreem, Original)', name: n, expected: expected[n], tvEnd: tvEnd[n], phoneEnd: phEnd[n], diff: tvEnd[n] - expected[n] });
    }
    expect(errors).toEqual([]);
    await context.close();
  });

  test('Potje 4: 3 spelers, Pro, Medium (foute titel = Mis + Niemand goed, Perfect, Foute steal)', async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext();
    const errors = watchErrors(context);
    const tv = await openTv(context);
    const host = await joinPhone(context, tv, 'Eva');
    await host.getByTestId('niveau').getByText('Pro').click();
    await host.getByTestId('drank-medium').click();
    await host.locator('.seg button', { hasText: /^6$/ }).click();
    const p2 = await joinPhone(context, tv, 'Freek');
    const p3 = await joinPhone(context, tv, 'Gijs');

    await host.getByTestId('start').click();
    const explain = await readExplainAmounts(host);
    expect(explain['Titel fout']).toBeUndefined(); // D3: Pro heeft geen aparte "Titel fout"
    await host.getByTestId('begrepen').click();

    const names = ['Eva', 'Freek', 'Gijs'];
    const phones: Record<string, Page> = { Eva: host, Freek: p2, Gijs: p3 };
    const expected: Record<string, number> = { Eva: 0, Freek: 0, Gijs: 0 };

    let idx = 0;
    while ((await tvMini(tv)).phase !== 'winner') {
      await expect.poll(async () => (await tvMini(tv)).phase, { timeout: 20_000 }).toMatch(/^(placing|winner)$/);
      if ((await tvMini(tv)).phase === 'winner') break;
      const cur = await tvMini(tv);
      const activeName = cur.players.find((p) => p.id === cur.turn!.playerId)!.name;
      const others = names.filter((n) => n !== activeName);
      let plan: TurnPlan = { correct: true, judgeOk: true, giveMode: idx === 2 ? 'tv' : 'player' };
      if (idx === 0) {
        // Plek goed, titel fout → kost de kaart (Mis + Niemand goed)
        plan = { correct: true, judgeOk: false };
      } else if (idx === 1) {
        // Plek goed + titel goed (Perfect) + foute steal
        plan = { correct: true, judgeOk: true, stealBy: [{ name: others[0], correct: false }], giveMode: 'host' };
      }
      idx++;
      await runTurn(tv, phones, names, 'Eva', plan, expected, explain, allSeenReasons, allSeenGiveModes);
    }

    await expect(tv.getByTestId('tv-slokkenlijst')).toBeVisible({ timeout: 15_000 });
    const tvEnd = await readTvEndList(tv);
    for (const n of names) {
      const phEnd = await readPhoneEndList(phones[n]);
      expect(tvEnd[n]).toBe(expected[n]);
      expect(phEnd[n]).toBe(expected[n]);
      summaryRows.push({ game: 'Potje 4 (3 spelers, Medium, Pro)', name: n, expected: expected[n], tvEnd: tvEnd[n], phoneEnd: phEnd[n], diff: tvEnd[n] - expected[n] });
    }

    // E3: controleer dat alle straffen en alle 3 manieren van uitdelen zijn voorgekomen!
    for (const req of ['Mis', 'Niemand goed', 'Gestolen', 'Foute steal', 'Perfect', 'Titel fout', 'Laatste', 'Gelijke stand']) {
      expect(allSeenReasons.has(req), `Straf "${req}" moet minstens 1× zijn voorgekomen`).toBe(true);
    }
    for (const mode of ['player', 'host', 'tv']) {
      expect(allSeenGiveModes.has(mode), `Uitdelen via "${mode}" moet zijn voorgekomen`).toBe(true);
    }
    console.log('\n=== E6 SLOKKENTABEL ===');
    console.log(JSON.stringify(summaryRows, null, 2));
    expect(errors).toEqual([]);
    await context.close();
  });

  test('10 teams met lange namen: uitdelen past op tv (1920×1080), telefoon (390×844) en 320 breed', async ({ browser }) => {
    const context = await browser.newContext();
    const errors = watchErrors(context);
    const tv = await openTv(context);
    const { code, chan } = await tv.evaluate(() => JSON.parse(localStorage.getItem('tt:tv:current')!));
    const songs = JSON.parse(readFileSync('public/songs-demo.json', 'utf8')) as Song[];
    const now = await tv.evaluate(() => Date.now());
    let s = createGame({ code, songs, seed: 42, now, settings: { drinking: true, drinkLevel: 'extreem', teams: true, goal: 10 } });
    const longNames = [
      'De Hitmachines',
      'Kookabura Club',
      'Nachtradio 010',
      'Gouden Platen!',
      'Vinyl Meesters',
      'Disco Inferno!',
      'Beatles Fanbox',
      'Top 2000 Held!',
      'Muziekkenners!',
      'Laatste Ronde!',
    ];
    for (let i = 0; i < 10; i++) {
      s = apply(s, {
        type: 'join',
        playerId: `t${i}`,
        secret: `sec${i}`,
        actionId: `j${i}`,
        name: longNames[i],
        color: PLAYER_COLORS[i].hex,
        members: ['Sanne', 'Daan', 'Mila'],
        now: now + i,
      } as GameEvent).state;
    }
    s = {
      ...s,
      phase: 'reveal',
      cardPause: true,
      waitProceed: true,
      reveal: {
        playerId: 't0',
        song: songs[0],
        slot: 0,
        correct: false,
        placeCorrect: false,
        yearGuess: null,
        yearCorrect: null,
        pending: false,
        candidate: null,
        level: 'original',
        between: [1970, 1990],
        cardsAfter: 1,
        steals: [],
        stolenBy: 't1',
        claim: false,
        flipped: false,
        guesses: [],
      },
      drinks: [
        { id: 'd:10:0', kind: 'drink', playerId: 't0', sips: 7, reason: 'Mis & gestolen!', scope: 'place' },
        { id: 'd:10:1', kind: 'give', playerId: 't1', sips: 4, reason: 'Gestolen! Deel uit', targetId: null, scope: 'place' },
      ],
      version: 50,
    };
    await tv.evaluate((st) => (window as unknown as { __ttSet: (x: unknown) => void }).__ttSet(st), s);

    // Host-telefoon verbinden
    const ph = await context.newPage();
    await ph.setViewportSize({ width: 390, height: 844 });
    await ph.addInitScript(
      ({ c, ch }) => sessionStorage.setItem('tt:phone', JSON.stringify({ code: c, chan: ch, playerId: 't0', secret: 'sec0' })),
      { c: code, ch: chan },
    );
    await ph.goto(`/speel/${code}?net=lokaal#${chan}`);
    await expect(ph.getByTestId('host-uitdelen')).toBeVisible({ timeout: 10_000 });
    await expect(ph.getByTestId('doorgaan')).toBeVisible();
    await expect(ph.getByTestId('doorgaan')).toBeDisabled();
    const box = await ph.getByTestId('doorgaan').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    await noHScroll(ph, 391);
    await ph.screenshot({ path: `${SHOTS}/10-telefoon-10-teams-uitdelen.png` });
    await tv.screenshot({ path: `${SHOTS}/11-tv-10-teams-uitdelen.png` });

    // 320 breed alleen op horizontale scroll
    await ph.setViewportSize({ width: 320, height: 700 });
    await ph.waitForTimeout(200);
    await noHScroll(ph, 321);

    expect(errors).toEqual([]);
    await context.close();
  });
});
