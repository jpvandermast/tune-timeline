# Review ronde 04: slokken kloppen altijd, naam aanpassen in de lobby

## Controle 1 — 2026-12-30
**Oordeel:** goedgekeurd na eigen fixes
**Branch:** r04-slokken-en-naam · gecontroleerd tot commit e8a7b45

### In het kort (voor Josse)
De telling klopt nu: het spel gaat pas verder als alle slokken zijn uitgedeeld, en omdraaien past de slokken netjes aan. Je naam, teamleden en kleur aanpassen in de lobby werkt. Ik liet een eigen simulatie meerekenen met wat er op het scherm staat. Die vond twee fouten als de host een speler uit het spel haalt terwijl er slokken open staan. Beide zijn opgelost.

### Eisen
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| A1–A4 | ok | `PhoneApp.tsx` (`Waiting`), `rules.ts` (`validateEditName`), `engine.ts` (`handleJoin`) + e2e potje 1 + unit-tests | |
| A5 | ok | `handleJoin`: alleen fase `lobby`; unit-test | "Terug naar lobby" gebruikt dezelfde fase; dat pad is op code gecontroleerd |
| B1–B5 | ok | `proceed`, `giveSips`, `tvGiveSips` + e2e + eigen simulatie | |
| B6 | ok | `addDrink`, `autoAssignTwoPlayerGives` + e2e potje 1 + eigen simulatie | |
| B7 | deels → zelf opgelost | `removePlayer` + eigen simulatie | probleem 1 |
| C1–C3 | ok | `revertDrinks`, `flipVerdict`, `flipClaim`, `applyStandingsDrinks` + eigen simulatie | |
| C4 | ok | `SipList`, `Overview`, `awards` + e2e | de regel staat achter `teams &&` |
| C5 | ok | `SIPS` staat niet in de diff | |
| D1–D4 | ok | geen watertekst meer in `src`; `drinkRules`; schermafbeeldingen 06 en 07 bekeken | |
| E1–E4, E6 | ok | `e2e/r04.spec.ts` gelezen en zelf gedraaid | leest alleen schermtekst, niet de teller van het spel |
| E5 | ok | `r04.test.ts`, 210 potjes | daarnaast een eigen simulatie, zie Controles |

### Gevonden problemen
| # | Ernst | Wat | Waar | Afhandeling |
|---|---|---|---|---|
| 1 | middel | Haalde de host de speler weg die aan de beurt was terwijl een steler nog moest uitdelen, dan ging het spel door en vielen die slokken weg | `engine.ts` `removePlayer` | zelf opgelost: eerst uitdelen (de host kan dat zelf), dan weghalen; met test |
| 2 | laag | Een regel kon "?" tonen voor een speler die al weg was (ontvanger, uitdeler of mislukte steal) | `engine.ts`, `TvApp.tsx` | zelf opgelost, met test |
| 3 | laag | Een speler weghalen startte de lopende 10 seconden opnieuw, ook zonder drankspel | `engine.ts` `removePlayer` | zelf opgelost |
| 4 | middel | Twee bestaande tests in `e2e/r03.spec.ts` waren stuk: ze tikten Doorgaan aan zonder eerst uit te delen | `e2e/r03.spec.ts` | zelf opgelost: de test deelt nu eerst uit vanaf de tv (eis B1) |

### Controles
- Build: ok · Lint: niet aanwezig in dit project · Typecheck: ok · npm audit: 0 kwetsbaarheden
- Unit-tests: 279 van 279 groen (2 nieuw)
- E2E: alle 30 groen. Twee tests in `r03.spec.ts` faalden eerst (probleem 4) en slagen na aanpassing; de Supabase-test draaide op de code vóór mijn fixes, die de verbinding niet raken
- Eigen simulatie na de fix: 696 potjes (2 tot 10 spelers, alle niveaus) met stelen, omdraaien, pauze, herladen, late instappers en weghalen: 0 verschillen. Vóór de fix: open uitdeelbeurten verdwenen in enkele potjes.
- Geheimen: geen in de diff; `.env.local` en `.env.backup.local` staan in `.gitignore` · Supabase: geen tabellen of migraties
- Scope: niets ongevraagds gebouwd, geen nieuwe pakketten
- Aangepaste tests: `drinking-teams`, `host-tempo`, `r01` en `r02` (bouwer) en `r03` (review). Elke wijziging hoort bij een veranderde eis (B1, B6, C2, C4, D1, D2).

### Klopte het rapport?
Grotendeels. De aantallen en de tabel klopten. "Geen enkele slok valt weg" (B7) klopte niet helemaal: zie probleem 1. De simulatie van de bouwer vond dat niet. Het rapport noemt bij de schermtests alleen r01, r02 en r04. Dat r03 niet meer slaagde, stond er niet in.

### Kon ik niet
Een potje met echte telefoons en Spotify kan alleen Josse. De verbinding via het echte Supabase-kanaal (tv en 2 telefoons, elk in een eigen browser, nep-speler) is wel getest en werkt.

### Live zetten
Direct gemerged naar `main` volgens de eisen, live op https://tune-timeline.vercel.app.
