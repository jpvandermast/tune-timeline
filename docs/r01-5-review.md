# Review ronde 01: admin bepaalt tempo en oordeel

*Uitgevoerd en gecontroleerd door Claude Code · 2026-12-06 · maatstaf: `docs/r01-1-eisen.md`*

## Samenvatting

- **Titel + artiest beoordeelt alleen de host.** Het stemmen door spelers ("Fout!"/"Klopt") is weg. De host kiest Goed/Fout (wisselen mag) en tikt Bevestigen. Geen timer.
- **Doorgaan bij slokken.** Met drankspel aan en slokken op het scherm (na een beurt of in de tussenstand) wacht het spel op "Doorgaan" van de host. Zonder slokken gaat alles vanzelf door zoals eerst.
- **Tv-noodknoppen** voor Goed/Fout, Bevestigen en Doorgaan, alleen op de tv-pagina.

Testresultaat: `npm run build` groen · `npm test` 206 tests groen (8 bestanden) · `npm run e2e` groen (inclusief 4 nieuwe schermtests in `e2e/r01.spec.ts`). Screenshots: `docs/screenshots/r01/`.

## Per eis

| Eis | Gehaald | Hoe gecontroleerd | Niet te testen |
|---|---|---|---|
| **A1** scherm met slokken blijft staan tot Doorgaan, ook na 60 s | ja | Vitest `host-tempo.test.ts` (onthulling 120 s, uitslag 90 s, tussenstand 120 s). Playwright r01: 8 s wachten tijdens oordeel, 7 s na tv-herladen in tussenstand (langer dan de oude 6 s); screenshots 05, 08, 11, 14 | echte avond met echte drankjes |
| **A2** zowel einde beurt als tussenstand | ja | Vitest (reveal, objection-uitslag, standings met "Laatste plek"/"Gelijke stand"); Playwright r01 beurt 1–3 + tussenstand | – |
| **A3** geen slokken of drankspel uit = automatisch | ja | Vitest (drankspel uit: 5 s + 6 s; drankspel aan zonder slokken; oordeel zonder slokken 2,5 s); Playwright r01 beurt 4 en Pro-test | – |
| **A4** geen "Gedaan"-knoppen; Doorgaan mag zonder uitdelen | ja | Vitest (Doorgaan met open uitdeel-actie; uitdelen tijdens wachten; geen `done`-intent); Playwright: Daan deelt uit tijdens het wachten | – |
| **A5** host ziet Doorgaan + wie wat drinkt; anderen "Wachten tot … doorgaat" | ja | Playwright r01 (`doorgaan`, `slokken-overzicht`, `wacht-doorgaan`); screenshots 06, 07, 12, 13, 21 | echte telefoons (leesbaarheid in de hand, trillen) |
| **A6** tv toont wachten, geen kloppende-niet-meer aftelbalk | ja | De tijdbalk onderin wordt vervangen door "Slokken! Wachten tot Josse doorgaat" + "Doorgaan (tv)"; Playwright `tv-wacht-doorgaan`; screenshots 05, 08, 11, 14, 22 | echte tv op afstand |
| **B1** stemmen door spelers volledig weg | ja | Intent `objection` verwijderd uit engine en `PHONE_INTENTS`; Vitest (oude intent doet niets); Playwright: geen `goed`/`fout` bij Mila | – |
| **B2** host ziet echte titel/artiest, Goed/Fout, daarna Bevestigen | ja | Vitest (kiezen telt niet, pas Bevestigen); Playwright r01; screenshots 01, 04 | – |
| **B3** geen timer op het oordeel | ja | Fase `objection` heeft `deadline = null` tot Bevestigen; Vitest (120 s, ook als niemand anders online is) | – |
| **B4** Original/Pro/Expert, twee rijen één bevestiging | ja | Vitest (Original token/max 5/slok; Pro kaart wel/niet; Expert twee rijen); Playwright Pro met goede steler; screenshots 15–17, 19–20 | – |
| **B5** host beoordeelt eigen beurt | ja | Vitest; Playwright r01 beurt 3 ("Had jij titel + artiest goed?"); screenshot 10 | – |
| **B6** wisselen Goed↔Fout vóór Bevestigen | ja | Vitest; Playwright Goed → Fout → Goed → Bevestigen; screenshot 04 | – |
| **B7** na Bevestigen resultaat, dan A | ja | Vitest (met slokken wachten, zonder 2,5 s); Playwright beurt 1, 2 en Pro | – |
| **C1** tv-noodknoppen, alleen vanaf de tv-pagina | ja | Tv-events `tvJudge`/`tvConfirmJudge`/`tvProceed` staan niet in `PHONE_INTENTS`, dus het kanaal laat ze niet door; Vitest; Playwright test 3 (host-tabblad gesloten, tv beoordeelt) en "Doorgaan (tv)" in test 1; screenshot 18 | – |
| **C2** engine negeert gewone spelers | ja | Engine controleert `hostId`; Vitest (judge/confirm/proceed van spelers en actieve speler, verkeerd geheim); Playwright: Mila stuurt nep-"proceed"/"confirmJudge" via het kanaal → genegeerd | – |
| **C3** pauze, herverbinden, "Ik speelde al", late instappers, wegvallers | ja | Vitest (pauze, tv-resume, presence, reclaim host, late instapper, speler verwijderen, host offline + tv-knop, oude opgeslagen status); Playwright (pauze via hostmenu, telefoon herladen, tv herladen) | echte wifi/4G-wissels en vergrendelen van telefoons |
| **C4** nieuwe host krijgt knoppen | ja (deels n.v.t.) | Een host overdragen bestaat niet in de app. Met "Ik speelde al" blijft de host-id gelijk en krijgt de nieuwe telefoon de knoppen (Vitest) | – |
| **C5** plaatsing omdraaien en hostmenu blijven werken | ja | Vitest (omdraaien tijdens wachten, titel + artiest omdraaien zonder nieuwe timer, bestaande hostmenu-tests) | – |
| **D1** bestaande regels intact | ja | Alle bestaande Vitest- en Playwright-tests groen (stemtests vervangen door host-tests, niet verwijderd) | echte Spotify |
| **D2** build, test, e2e groen; nieuwe tests | ja | zie boven; nieuw: `src/game/__tests__/host-tempo.test.ts` (32 tests), herschreven blok in `tokens.test.ts`, `e2e/r01.spec.ts` (4 tests) | – |
| **D3** Nederlands, leesbaar op 390×844 en tv met 10 spelers | ja | Playwright: geen horizontale scroll op 390 px, Doorgaan-knop binnen beeld, niets buiten het tv-podium met 10 lange namen en 11 slokmeldingen; 0 console-errors in alle r01-tests; screenshots 19–22 | echte telefoons met grote lettergrootte |

## Keuzes die ik zelf maakte

1. **Wachtstand als vlag** `waitProceed` (geen nieuwe fase): het scherm (onthulling, uitslag, tussenstand) blijft gewoon staan, alleen zonder timer. Minder kans op randgevallen in bestaande code.
2. **Onthulling zonder titel-claim maar met slokken:** de onthulling speelt eerst gewoon 5 s af (animatie), daarna verschijnt "Doorgaan". Met een claim gaat het na 5 s eerst naar het oordeel.
3. **Slokken van de onthulling blijven staan tijdens en na het oordeel** (Original). Voorheen verdwenen ze bij de uitslag van het bezwaar; nu blijft "Mis!" zichtbaar tot Doorgaan, zodat de host het overzicht compleet ziet.
4. **Tv:** de tijdbalk onderin wordt de wachtregel met de noodknop, zodat er nooit een balk staat die niets betekent. Bij veel slokken (11 meldingen) groeien de slokpillen omhoog en worden kleiner, en schuift de kaart wat op.
5. **Gewone speler stuurt een host-actie:** korte melding "Dat beslist Josse (de host)." en verder niets.
6. **Pauze:** tijdens pauze kunnen beoordelen en doorgaan niet (ook niet via de tv); na hervatten wacht het scherm gewoon verder.
7. **Andere telefoons** zien tijdens het oordeel de kaart met titel/artiest (die is op dat moment al onthuld en staat ook op de tv) plus "Wachten tot Josse titel + artiest beoordeelt…". Vóór de onthulling lekt er niets (ongewijzigd).
8. **Oude opgeslagen spellen** (tv herladen midden in een oud stem-bezwaar) worden omgezet naar een open host-oordeel.

## Niet te testen (zelf proberen)

- Echte telefoons (iPhone en Android): grootte van de knoppen Goed/Fout/Bevestigen/Doorgaan, trillen bij slokken, scherm aan houden, vergrendelen en terugkomen tijdens het wachten.
- Echte Spotify op de tv-pc: muziek speelt door (op vol volume) zolang er op Doorgaan gewacht wordt; bij een heel lange pauze kan het nummer aflopen. Kijk of dat prettig is.
- Echte Supabase-verbinding met meerdere telefoons (lokaal alleen via `?net=lokaal` getest; `RUN_SUPABASE=1` niet gedraaid om Supabase niet aan te raken).

## Suggesties (niet gebouwd)

- Muziek zachter zetten zolang op Doorgaan gewacht wordt.
- Een "host overdragen"-knop in het hostmenu (bestaat nu niet).
- `docs/concept-v2/CONCEPT.md` 2.7 beschrijft nog het oude stemmen; bijwerken als je CONCEPT als naslag blijft gebruiken.
