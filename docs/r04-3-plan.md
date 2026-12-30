# Plan ronde 04: slokken kloppen altijd, naam aanpassen in de lobby

*Branch: r04-slokken-en-naam · Uitvoering: in één keer*

## Wat ik heb gelezen
- `docs/r04-1-eisen.md` (maatstaf) en `docs/r04-2-opdracht-antigravity.md` (vaste regels, aandachtspunten, 5 voorbeelden en testvereisten).
- `docs/ontwerp/r04-ontwerp.html` (volledig gelezen): vijf aangepaste schermen (Lobby aanpassen, Uitdelen voor host/uitdeler/ander, 2 teams, Tv-onderbalk, Eindlijst, Uitleg) met exacte teksten en CSS-klassen (`.edit`, `.li.mine`, `.err`, `.openg`, `.legend`).
- `docs/r02-1-eisen.md` (tabel A2 met alle slokaantallen) en `docs/r03-1-eisen.md` (10 s pauze vs wachten op host) + `README.md`.
- Spelmotor en netwerk: `src/game/engine.ts`, `rules.ts`, `public.ts`, `types.ts`, `src/net/messages.ts`, `src/tv/useTvGame.ts`. Bevestigd: `proceed` controleert nu niet op open `give`, `giveSips` accepteert alleen de uitdeler zelf, `flipVerdict`/`flipClaim` passen `drinks`/`stats.sips` niet aan, `handleJoin` controleert geen dubbele naam en maakt `members` niet leeg, `WATER_NOTE` staat op 3 plekken.
- UI en bestaande tests: relevante delen van `src/tv/TvApp.tsx`, `src/phone/PhoneApp.tsx` en een zoekslag over `src/game/__tests__/` en `e2e/` om te zien welke bestaande tests op veranderde eisen leunen.

## Skills
Geen extra skills in `docs/r04-1-eisen.md`. Vaste skill `ponytail` (`~/.gemini/config/skills/ponytail/SKILL.md`, niveau `full`) gelezen: kleinste volledige wijziging binnen bestaande patronen, zonder overbodige abstracties.

## Designsysteem
- `DESIGN.md` gelezen: bestaat niet (en wordt niet aangemaakt) · algemene regels (`../Designsysteem/01-regels.md`) gelezen: ja (voor spellen gelden Bevestigen, Tekst en Leesbaar) · ontwerp doorgeklikt: nee (volledig gelezen in `docs/ontwerp/r04-ontwerp.html`; browsercontrole op de gebouwde schermen volgt bij het bouwen).
- Waar de kleuren en maten in de code komen: `src/ui/styles.css` (bestaande nachtradio-variabelen + nieuwe klassen uit `r04-ontwerp.html`: `.edit`, `.li.mine`, `.err`, `.openg`, `.legend`).

## Techniek (mijn keuzes)
- **Stack:** bestaande Vite + React + TypeScript-app, geen nieuwe pakketten, geen Supabase-tabellen.
- **Datamodel (`src/game/types.ts`):**
  - `DrinkAction` krijgt optioneel `scope?: 'turn' | 'claim' | 'standings'` zodat bij omdraaien precies de juiste straffen teruggedraaid worden (zonder bv. een al uitgedeelde steal-slok te wissen bij `flipClaim`).
  - `Reveal` krijgt optioneel `claimOk?: boolean | null` zodat we ook in de tussenstand nog weten of een Original-claim goed of fout was.
  - `GameState` krijgt `turnDrinks: DrinkAction[]` (aangevuld in `createGame` en `migrate` met `[]`): bewaart de drankacties van de laatste beurt wanneer `endTurn` doorgaat naar `standings`, zodat `flipVerdict` in de tussenstand ze exact kan terugdraaien.
  - `GameEvent` krijgt `{ type: 'tvGiveSips'; drinkId: string; targetId: string; now: number }` (alleen tv-noodknop, nooit in `PHONE_INTENTS`).
- **Schermopbouw:** exact volgens `docs/ontwerp/r04-ontwerp.html` (telefoon: aanpassen in lobby, open uitdeelblok bij host, 2-teams weergave, vernieuwde eindlijsttekst, uitleg als `.legend`-lijst; tv: open uitdeelknoppen en geblokkeerde `Doorgaan (tv)` in onderbalk, kortere voorwaarden in `.udrules`, eindlijsttekst).

## Fases
- Fase 1 (alles in één keer): A1–A5, B1–B7, C1–C5, D1–D4, E1–E6.

## Aanpak in gewone taal
Alle spelregels blijven op één plek: de pure spelmotor op de tv (`src/game/engine.ts`). We zorgen eerst dat de motor waterdicht telt: doorgaan is geblokkeerd zolang er nog slokken uitgedeeld moeten worden, de host en de tv mogen mee-aantikken, bij 2 spelers gaan slokken direct naar de ander, en bij omdraaien (ook in de tussenstand) worden eerst de oude straffen exact van de teller afgehaald en daarna de nieuwe opgeteld. Daarna maken we het aanpassen van naam, teamleden en kleur in de lobby veilig (geen lege of dubbele namen, geen bezette kleur, ook leegmaken van teamleden). Vervolgens werken we de schermen op telefoon en tv bij volgens het ontwerp, inclusief de duidelijkere uitleg zonder de waterzin. Tot slot bewijzen we dat de teller altijd klopt met een snelle simulatie van 200+ willekeurige potjes én een echte browsertest met meerdere tabbladen.

## Stappen
| # | Stap | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 1 | Spelmotor: uitdelen blokkeren, host/tv laten aantikken, 2-spelers auto-toewijzen, `removePlayer` + `migrate` | B1–B7, C1, C5 | `src/game/types.ts`, `src/game/engine.ts`, `src/tv/useTvGame.ts` | `npm test` (nieuwe unit-tests + bijwerken r01/r03-tests voor gewijzigde eis) |
| 2 | Spelmotor: `flipVerdict` en `flipClaim` laten meetellen (in onthulling, oordeel en tussenstand) + timer/wachtstatus bijwerken | C2, C3, B7 | `src/game/types.ts`, `src/game/engine.ts` | `npm test` (alle 5 uitgewerkte voorbeelden + 2× omdraaien + halverwege starten) |
| 3 | Spelmotor: naam, teamleden (ook leeg) en kleur aanpassen in alleen de lobby, met dubbele-naam- en kleurcheck | A2–A5 | `src/game/engine.ts` | `npm test` (unit-tests A2–A5, race condition, spel start tijdens bewerken) |
| 4 | Regels & uitleg: `WATER_NOTE` weg, `drinkRules` uitbreiden met duidelijke voorwaarden voor Original/Pro/Expert | D1–D4, C5 | `src/game/rules.ts` | `npm test` (unit-tests voor alle niveaus × drankniveaus) |
| 5 | Telefoon & tv UI + CSS: lobby aanpassen, uitdelen (host/uitdeler/ander/tv), 2 teams, eindlijsttekst, uitleg-lijst en tv-uitleg | A1–A5, B1–B6, C4, D1–D4 | `src/phone/PhoneApp.tsx`, `src/tv/TvApp.tsx`, `src/ui/styles.css` | `npm run build` + bestaande e2e bijwerken waar eis veranderde (`e2e/r02.spec.ts`, `e2e/r01.spec.ts`) |
| 6 | Simulatie (200+ willekeurige potjes) + volledige browsertest (`e2e/r04.spec.ts`) + browsercheck op 390×844, 1920×1080 en 320 breed + screenshots in `docs/screenshots/r04/` | E1–E6 | `src/game/__tests__/r04.test.ts`, `e2e/r04.spec.ts`, `docs/r04-4-rapport.md`, `README.md` | `npm run build`, `npm test`, `npm run e2e`, browsercheck (0 console-errors, 10 teams lange namen) |

## Data (Supabase)
Geen nieuwe tabellen of migraties. Alleen het bestaande realtime-kanaal (geen wijziging aan `PHONE_INTENTS`, want `tvGiveSips` blijft alleen lokaal op de tv en aanpassen gebruikt de bestaande `join`-intent).

## Lastige regels uitgewerkt

### 1. 3 teams, Medium: mis en gestolen, andere steler fout; host tikt naam aan (B1, B2, B5, C1)
- **Situatie halverwege:** 3 teams `A` (host), `B`, `C` op Medium (`stolen: 2, thiefGives: 2, failedSteal: 1`). Teller vóór de beurt: `A: 4, B: 3, C: 2`.
- **Stap 1 (Onthulling):** `A` legt mis; `B` steelt goed; `C` steelt fout.
  - `Mis & gestolen!` (+2 voor `A`), `Mislukte steal` (+1 voor `C`), `Gestolen! Deel uit` (`give`, 2 slokken door `B`, `targetId: null`).
  - **Teller:** `A: 6, B: 3, C: 3`. `waitProceed = true`. Knop Doorgaan is grijs (`"Eerst nog uitdelen"`). Een verstuurde `proceed` of `tvProceed` wordt genegeerd.
- **Stap 2 (Host `A` tikt `C` aan namens `B`):** `giveSips` accepteert de host (en sluit alleen de uitdeler `B` uit als doel; host `A` had dus ook zichzelf mogen aantikken). `d.targetId` wordt `C`, `C` krijgt +2. Een gelijktijdige tik van `B` op `A` doet niets omdat `targetId` al gezet is.
  - **Teller:** `A: 6, B: 3, C: 5`. Doorgaan wordt actief.
- **Stap 3 (Host tikt Doorgaan):** volgende beurt start. **Teller:** `A: 6, B: 3, C: 5`.
- **Vastgelegd vs berekend:** `stats.sips` wordt bij elk ontstaan/toewijzen direct bijgewerkt; `hasOpenGives(s)` wordt steeds berekend uit `s.drinks`.
- **Test:** unit-test én e2e-test die halverwege start, `proceed` vóór uitdelen test, host laat aantikken, dubbele tik test en teller controleert.

### 2. 2 teams, Veel: perfecte beurt; slokken gaan vanzelf naar de ander (B6, C1)
- **Situatie halverwege:** 2 teams `A` (host), `B` op Veel (`perfect: 3`). Teller vóór de beurt: `A: 5, B: 7`.
- **Stap 1 (Host bevestigt titel + artiest = Goed bij goede kaart van `A`):** `addDrink('give', A, 3, 'Perfecte beurt! Deel uit')` ziet `players.length === 2`, vult direct `targetId = B` in en telt +3 op bij `B`.
  - **Teller:** `A: 5, B: 10`.
  - **Scherm:** geen keuze-knoppen; `B` ziet direct 3 slokken van `A`; `waitProceed = true` met Doorgaan direct actief.
- **Stap 2 (Host tikt Doorgaan):** **Teller:** `A: 5, B: 10`.
- **Vastgelegd vs berekend:** `targetId` en `stats.sips` worden direct bij `addDrink` vastgelegd.
- **Test:** unit-test + e2e-test met 2 teams op Veel (en ook bij 3→2 via `removePlayer`).

### 3. Mis op Extreem, host draait om naar goed en weer terug (C2)
- **Situatie halverwege:** 3 teams `A` (host), `B`, `C` op Extreem Original (`miss: 6, nobody: 1`), geen claim, geen steals. Teller vóór de beurt: `A: 10, B: 8, C: 6`.
- **Stap 1 (Onthulling: `A` mis):** `Mis!` (+6 voor `A`), `Niemand goed!` (+1 voor allen).
  - **Teller:** `A: 17, B: 9, C: 7`. `waitProceed = true`, `deadline = null`.
- **Stap 2 (Host kiest `flipVerdict` → Goed):** `A` krijgt de kaart; oude straffen (`Mis!` 6 van `A`, `Niemand goed!` 1 van allen) gaan uit `s.drinks` en van `stats.sips` af.
  - **Teller:** `A: 10, B: 8, C: 6` (gelijk aan meteen goed). Er zijn geen slokken meer → `waitProceed = false`, 10 s timer (`TIMES.cardPause`) start.
- **Stap 3 (Host kiest `flipVerdict` opnieuw → Mis):** kaart weer weg; `Mis!` (+6 voor `A`) en `Niemand goed!` (+1 voor allen) komen terug.
  - **Teller:** `A: 17, B: 9, C: 7` (exact als stap 1). `waitProceed = true`, `deadline = null`.
- **Vastgelegd vs berekend:** actieve straffen staan met `scope` in `s.drinks`; bij omdraaien worden oude straffen exact afgetrokken en nieuwe berekend.
- **Test:** unit-test + e2e-test op Extreem met 1× en 2× omdraaien + controle op timer/wachtstatus.

### 4. Omdraaien in de tussenstand waardoor een ander team laatste staat (C2, C3)
- **Situatie halverwege:** 3 teams `A` (host), `B`, `C` op Medium Original (`miss: 1, nobody: 1, last: 1`), einde ronde 2, laatste beurt is van `A` (geen claim, geen steals). Vóór de beurt: kaarten `A: 2 (2 tok), B: 3 (1 tok), C: 4 (2 tok)`; teller `A: 3, B: 4, C: 2`.
- **Stap 1 (Onthulling: `A` mis):** `Mis!` (+1 `A`), `Niemand goed!` (+1 allen). **Teller:** `A: 5, B: 5, C: 3`.
- **Stap 2 (Doorgaan → tussenstand):** `s.turnDrinks` bewaart `[Mis!(A,1), Niemand(all,1)]`. `A` heeft de minste kaarten (2) → `Laatste plek!` (+1 `A`, `scope: 'standings'`).
  - **Teller:** `A: 6, B: 5, C: 3`.
- **Stap 3 (In tussenstand kiest host `flipVerdict` → `A` toch Goed):**
  - Kaart naar `A` → kaarten worden `A: 3 (2 tok), B: 3 (1 tok), C: 4 (2 tok)`.
  - Oude beurtstraffen uit `s.turnDrinks` eraf: `A −2, B −1, C −1` → tussenteller `A: 4, B: 4, C: 2`.
  - Oude tussenstandstraf (`Laatste plek!` `A −1`) eraf → tussenteller `A: 3, B: 4, C: 2`.
  - Nieuwe tussenstandstraf berekenen: laagste kaarten `A` (3) en `B` (3), minste tokens is `B` (1) → alleen `B` is laatste (`Laatste plek!` +1 `B`).
  - **Teller:** `A: 3, B: 5, C: 2` (exact gelijk aan een spel waarin `A` meteen goed lag!).
- **Stap 4 (Nogmaals `flipVerdict` → terug naar Mis):** `B −1`, oude beurtstraffen terug (`A +2, B +1, C +1`), `A` weer laatste (`+1`). **Teller:** `A: 6, B: 5, C: 3`.
- **Vastgelegd vs berekend:** `s.turnDrinks` legt de straffen van de laatste beurt vast zodat het verleden bij een latere wijziging in `standings` nog klopt; tussenstandstraffen worden steeds opnieuw uit de actuele kaarten/tokens berekend.
- **Test:** unit-test die in `standings` 1× en 2× omdraait (ook bij overgang naar `Gelijke stand!` én als er door omdraaien een `Perfecte beurt!` ontstaat) en vergelijkt met een spel zonder fout.

### 5. Titel + artiest omgedraaid van fout naar goed bij een goede kaart; daarna nog uitdelen (C2, B1)
- **Situatie halverwege:** 3 teams `A` (host), `B`, `C` op Veel Original (`claimWrong: 2, perfect: 3`). Teller: `A: 6, B: 4, C: 5`, `A` heeft 2 tokens. `A` legde de kaart goed en zette titel + artiest aan.
- **Stap 1 (Host bevestigt titel + artiest = Fout):** geen token; `Titel/artiest fout!` (`scope: 'claim'`, +2 voor `A`).
  - **Teller:** `A: 8, B: 4, C: 5`. `waitProceed = true`, Doorgaan actief.
- **Stap 2 (Host kiest `flipClaim` → Goed):** `A` krijgt +1 token (wordt 3). Alleen `scope: 'claim'` wordt teruggedraaid (`A −2`); omdat `r.correct === true` komt `Perfecte beurt! Deel uit` (`scope: 'claim'`, `give`, 3 slokken door `A`, `targetId: null`) erbij. Eventuele andere onthullingsslokken (bv. foute steals) blijven onaangeroerd.
  - **Teller:** `A: 6, B: 4, C: 5`. `waitProceed = true`, Doorgaan wordt weer grijs (`"Eerst nog uitdelen"`).
- **Stap 3 (`A` tikt `B` aan):** `d.targetId = B`, `B` krijgt +3. **Teller:** `A: 6, B: 7, C: 5`. Doorgaan actief.
- **Stap 4 (Extra: host kiest `flipClaim` nogmaals ná uitdelen → terug naar Fout):** `B −3` (omdat `give` al `targetId = B` had), `A +2`, token −1. **Teller:** `A: 8, B: 4, C: 5` (exact als stap 1).
- **Test:** unit-test die `flipClaim` test vóór en ná het uitdelen, met controle op geblokkeerde `proceed` en gelijke teller na 2× omdraaien.

### Overige lastige regels (kort)
| Eis | Situatie halverwege | Wat verandert er | Uitkomst ervoor → erna | Vastgelegd of steeds berekend | Test |
|---|---|---|---|---|---|
| B6 / Bijz. | 3 spelers (`A, B, C`), `B` heeft open `give` (2) én `C` heeft open `give` (2) | Host verwijdert `B` (`removePlayer`) | 2 open `give`s → `B`'s `give` vervalt; omdat er 2 spelers (`A, C`) overblijven gaat `C`'s `give` via B6 direct naar `A` (+2) | `s.drinks` en `stats.sips` direct bijgewerkt | unit-test `removePlayer` tijdens open uitdelen (vervallen + B6 + terug naar timer als geen slokken meer) |
| A4 / A5 | Lobby: `A` ("Josse", geel) en `B` ("Sanne", oranje) | `B` kiest "josse" of kiest tegelijk met `C` kleur roze; of host start spel terwijl `B` bewerkt | Dubbele naam/kleur → atomisch afgewezen met melding, `B` houdt oude naam/kleur. Start tijdens bewerken → fase wordt `explain`, niet-opgeslagen wijziging vervalt | Spelergegevens in `s.players`; uniekheid bij elke `join` berekend | unit-test `handleJoin` (leeg, hoofdletter-ongevoelig dubbel, kleur bezet, leden leegmaken, na `start` genegeerd) |

## Keuzes en aannames
- **Atomisch opslaan bij naam/kleur aanpassen:** als naam leeg/dubbel is óf de kleur net door een ander is gekozen, wordt de hele wijziging afgewezen met de juiste melding zodat een speler niet half bijgewerkt wordt.
- **Dubbele naam ook bij nieuw instappen in de lobby:** dezelfde hoofdletter-ongevoelige check geldt bij `join` voor nieuwe spelers in de lobby, zodat er nooit twee spelers met dezelfde naam kunnen ontstaan.
- **`flipVerdict` tijdens de korte onthullingsanimatie (vóór `cardPause`):** past `s.drinks` en `stats.sips` meteen aan, maar laat de lopende 3,2 s / 5 s animatietimer doorlopen zodat `afterReveal` daarna vanzelf kiest tussen wachten of 10 s pauze.
- **`tvGiveSips` in `useTvGame.ts`:** volgt exact hetzelfde veilige patroon als `tvProceed`/`tvJudge` (alleen lokaal vanaf de tv-pagina, nooit via `PHONE_INTENTS`).
- **Oude opgeslagen spellen (vóór ronde 04):** `migrate` vult `turnDrinks: []` aan en leidt ontbrekende `scope` op oude `DrinkAction`s af uit `reason`, zodat herladen zonder foutmelding werkt.
- **Aanpassen bestaande tests (alleen waar eis veranderde):** `src/game/__tests__/host-tempo.test.ts` (A4: doorgaan met open uitdeelbeurt), `src/game/__tests__/r02.test.ts` (uitlegtekst / 2-spelers indien geraakt), `e2e/r02.spec.ts` (watertekst verwijderd). Elke aangepaste test wordt met reden genoemd in het rapport.

## Wat ik niet kan doen
- Een potje met echte telefoons en echte Spotify-weergave (blijft voor Josse na het live zetten, zie `docs/r04-1-eisen.md`).

## Plancontrole
*(Claude Code vult dit in, niet de bouwer.)*
