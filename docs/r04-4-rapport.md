# Rapport ronde 04: slokken kloppen altijd, naam aanpassen in de lobby

**Branch:** r04-slokken-en-naam (gepusht, niet gemerged) · **Laatste commit:** *(zie laatste commit op branch)* · **Status:** klaar

## Voortgangslogboek
- [x] Stap 1: Spelmotor uitdelen blokkeren, host/tv laten aantikken, 2-spelers auto-toewijzen, `removePlayer` tijdens groot kaartje, en `migrate` (commit `4693668`).
- [x] Stap 2: Spelmotor `flipVerdict` en `flipClaim` volgens de vaste regel, met timer, pauze en winst in de tussenstand (commit `5846854`).
- [x] Stap 3: Spelmotor naam, teamleden (ook leeg) en kleur aanpassen in alleen de lobby, met dubbele-naam- en kleurcheck (commit `2806e07`).
- [x] Stap 4: Regels en uitleg: `WATER_NOTE` en `.water` weg, `drinkRules` uitgebreid met `amount` en `when` (commit `a623409`).
- [x] Stap 5: Telefoon- en tv-schermen + CSS bijgewerkt volgens ontwerp (lobby aanpassen, uitdelen host/uitdeler/ander/tv, 2 teams, eindlijsttekst, uitleg-lijst en tv-uitleg) + `r04.test.ts` (commit `d2935d5`).
- [x] Stap 6: Simulatie (210 potjes), 4 volledige browserpotjes in `e2e/r04.spec.ts`, visuele controle (10-teams tv-onderbalk bijgesteld), `README.md` en rapport afgerond.

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| A1 | gedaan | `src/phone/PhoneApp.tsx` (`Waiting`) | `e2e/r04.spec.ts` (Potje 1), screenshot `01` | Alleen bij eigen regel (`li.mine`) |
| A2 | gedaan | `src/phone/PhoneApp.tsx`, `src/game/engine.ts` (`handleJoin`) | `r04.test.ts`, `e2e/r04.spec.ts` | Zonder teams alleen naam en kleur; host blijft host |
| A3 | gedaan | `src/game/engine.ts` (`handleJoin`), `src/phone/PhoneApp.tsx` | `r04.test.ts`, `e2e/r04.spec.ts` | Lege `members`-lijst verwijdert teamleden overal |
| A4 | gedaan | `src/game/rules.ts` (`validateEditName`), `src/game/engine.ts`, `src/phone/PhoneApp.tsx` | `r04.test.ts`, `e2e/r04.spec.ts` | Leeg/dubbel/bezet atomisch geweigerd; eigen naam behouden mag altijd |
| A5 | gedaan | `src/game/engine.ts` (`handleJoin`: `s.phase !== 'lobby'`) | `r04.test.ts` | In `explain` genegeerd; nieuw instappen ongewijzigd |
| B1 | gedaan | `src/game/engine.ts` (`hasOpenGives`, `proceed`), `PhoneApp.tsx`, `TvApp.tsx` | `r04.test.ts`, `host-tempo.test.ts`, `e2e/r04.spec.ts` | Zowel telefoon-`proceed` als `tvProceed` genegeerd |
| B2 | gedaan | `src/game/engine.ts` (`giveSips`), `src/phone/PhoneApp.tsx` (`ProceedAct`) | `r04.test.ts`, `e2e/r04.spec.ts` | Uitdeler of host; eerste tik telt; andere speler genegeerd |
| B3 | gedaan | `src/game/types.ts` (`tvGiveSips`), `engine.ts`, `useTvGame.ts`, `TvApp.tsx` | `r04.test.ts`, `e2e/r04.spec.ts` (Potje 4 + 10 teams) | Niet in `PHONE_INTENTS` |
| B4 | gedaan | `src/game/engine.ts` (`hasOpenGives`), `PhoneApp.tsx`, `TvApp.tsx` | `r04.test.ts` | Alle open uitdeelbeurten apart getoond; doorgaan pas als alle klaar |
| B5 | gedaan | `src/game/engine.ts` (`giveSips`: `target.id === d.playerId`) | `r04.test.ts` | Uitdeler kan niet aan zichzelf uitdelen |
| B6 | gedaan | `src/game/engine.ts` (`addDrink`, `autoAssignTwoPlayerGives`) | `r04.test.ts`, `drinking-teams.test.ts`, `e2e/r04.spec.ts` (Potje 1) | Ook bij 3→2 via `removePlayer` en `migrate` |
| B7 | gedaan | `src/game/engine.ts` (`proceed`, `endTurn`, `flipVerdict`, `flipClaim`) | `r04.test.ts` (210 potjes), `e2e/r04.spec.ts` (4 potjes) | Geen enkele slok valt weg |
| C1 | gedaan | `src/game/engine.ts` (`addDrink`, `giveSips`, `revertDrinks`) | `r04.test.ts`, `e2e/r04.spec.ts` | 1× geteld per getoonde straf |
| C2 | gedaan | `src/game/engine.ts` (`flipVerdict`, `flipClaim`, `revertDrinks`, `syncDrinkTimer`) | `r04.test.ts` (voorbeelden 3, 5 + 1×/2×/3×), `e2e/r04.spec.ts` | Ook met `perfectTo` en tijdens pauze/animatie/oordeel |
| C3 | gedaan | `src/game/engine.ts` (`turnDrinks`, `drinkers`, `flipVerdict`, `applyStandingsDrinks`) | `r04.test.ts` (voorbeelden 4, 6, 7), `e2e/r04.spec.ts` (Potje 3) | Late instapper ongemoeid; winnende kaart → `win` |
| C4 | gedaan | `src/phone/PhoneApp.tsx` (`SipList`), `src/tv/TvApp.tsx` (`Overview`), `src/game/public.ts` | `e2e/r04.spec.ts` (Potje 1 & 3), `e2e/r02.spec.ts` | "zoveel nam ieder teamlid" alleen bij teams |
| C5 | gedaan | `src/game/rules.ts` (`SIPS`) | `r02.test.ts`, `r04.test.ts`, `e2e/r04.spec.ts` | Aantallen ongewijzigd |
| D1 | gedaan | `src/game/rules.ts`, `PhoneApp.tsx`, `TvApp.tsx`, `src/ui/styles.css` | `e2e/r02.spec.ts`, `e2e/r04.spec.ts` | `WATER_NOTE` en `.water` overal weg |
| D2 | gedaan | `src/game/rules.ts` (`drinkRules`), `src/phone/PhoneApp.tsx` (`explainPhone`) | `r04.test.ts`, `e2e/r04.spec.ts`, screenshot `06` | `.legend`-lijst met `amount` en `when` per straf |
| D3 | gedaan | `src/game/rules.ts` (`drinkRules`) | `r04.test.ts` (alle 9 combinaties), `e2e/r04.spec.ts` (Potje 4 Pro) | Pro/Expert geen aparte "Titel fout" |
| D4 | gedaan | `src/tv/TvApp.tsx` (`Explain`), `src/ui/styles.css` | `e2e/r04.spec.ts`, screenshot `07` | Korte voorwaarden in `.udrules`, alles past op 1920×1080 |
| E1 | gedaan | `e2e/r04.spec.ts` | `npx playwright test e2e/r04.spec.ts` | Tv + aparte tab per speler tot winnaar |
| E2 | gedaan | `e2e/r04.spec.ts` (`countScreen`, `readTvDrinks`, `readPhoneSips`) | `npx playwright test e2e/r04.spec.ts` | Leest alleen DOM-tekst, nooit `stats.sips`/`__tt().drinks` |
| E3 | gedaan | `e2e/r04.spec.ts` (Potjes 1–4) | `npx playwright test e2e/r04.spec.ts` | Alle 8 straffen + speler/host/tv uitdelen + beide flips |
| E4 | gedaan | `e2e/r04.spec.ts` (`readExplainAmounts`) | `npx playwright test e2e/r04.spec.ts` | Elke straf vergeleken met uitleg-scherm |
| E5 | gedaan | `src/game/__tests__/r04.test.ts` | `npm test` (210 potjes, 0 verschillen) | 2, 4 en 10 spelers, alle spel- en drankniveaus |
| E6 | gedaan | `docs/r04-4-rapport.md` (tabel hieronder) | zie tabel | 0 verschil in alle 4 potjes |

## Tabel E6 (echte browserpotjes uit `e2e/r04.spec.ts`)
| Potje | Speler / team | Verwacht (eigen lijst) | Eindlijst tv | Eindlijst telefoon | Verschil |
|---|---|---:|---:|---:|---:|
| Potje 1 (2 teams, Medium, Original) | Team Josse | 11 | 11 | 11 | 0 |
| Potje 1 (2 teams, Medium, Original) | Kookabura | 4 | 4 | 4 | 0 |
| Potje 2 (3 teams, Veel, Original) | Josse | 22 | 22 | 22 | 0 |
| Potje 2 (3 teams, Veel, Original) | Kookabura | 0 | 0 | 0 | 0 |
| Potje 2 (3 teams, Veel, Original) | De Hits | 0 | 0 | 0 | 0 |
| Potje 3 (4 spelers, Extreem, Original) | Anna | 0 | 0 | 0 | 0 |
| Potje 3 (4 spelers, Extreem, Original) | Bram | 4 | 4 | 4 | 0 |
| Potje 3 (4 spelers, Extreem, Original) | Celine | 0 | 0 | 0 | 0 |
| Potje 3 (4 spelers, Extreem, Original) | Daan | 16 | 16 | 16 | 0 |
| Potje 4 (3 spelers, Medium, Pro) | Eva | 25 | 25 | 25 | 0 |
| Potje 4 (3 spelers, Medium, Pro) | Freek | 9 | 9 | 9 | 0 |
| Potje 4 (3 spelers, Medium, Pro) | Gijs | 1 | 1 | 1 | 0 |

## Skills
- Geen extra skills in `docs/r04-1-eisen.md`.
- `ponytail` (`~/.gemini/config/skills/ponytail/SKILL.md`, niveau `full`): gelezen ja; toegepast door de bestaande `join`-intent en `DrinkAction`-structuur uit te breiden zonder nieuwe netwerkberichten, tabellen of overbodige abstracties.

## Designsysteem
- `DESIGN.md` bijgewerkt: bestaat niet (en niet aangemaakt).
- Wijkt af van het ontwerp: niets (alle 5 schermen en CSS-klassen overgenomen uit `docs/ontwerp/r04-ontwerp.html`; voor `.tv10 .tvgive` compactere knoppen toegevoegd zodat 9 lange teamnamen in 2 rijen in de tv-onderbalk passen zonder de grote kaart te raken).
- Ontbrak in het systeem: niets.

## Keuzes die ik maakte
- Geen afwijkingen van het gecontroleerde plan (`docs/r04-3-plan.md`).
- **Aangepaste bestaande tests (alleen waar de eis veranderde):**
  - `src/game/__tests__/drinking-teams.test.ts`: bij 2 spelers gaan de 2 slokken nu direct naar de ander (B6), dus geen aparte `giveSips`-call meer nodig.
  - `src/game/__tests__/host-tempo.test.ts`: A4 controleert nu dat `proceed` geblokkeerd is bij open uitdelen en pas na `giveSips` doorgaat (B1); C5 controleert nu dat `flipVerdict` zonder resterende slokken de 10 s pauze zet en terugdraaien weer wacht (Bijzondere situaties).
  - `e2e/r01.spec.ts`: bij open uitdelen van Daan is `doorgaan` nu disabled tot Daan uitdeelt, en bij Josse's perfecte beurt deelt Josse eerst uit (B1).
  - `e2e/r02.spec.ts`: watertekst-checks omgezet naar afwezigheid (D1), uitleg-check aangepast naar nieuwe notatie (D2/D4) en team-subtitel aangepast naar `"zoveel nam ieder teamlid"` (C4).

## Testresultaten
- Build: ok (`npm run build`: `tsc -b && vite build`)
- Unit-tests: 277 van 277 groen (`npm test -- --run`, 11 testbestanden incl. `r04.test.ts` met 210 willekeurige potjes)
- E2E-tests: `e2e/r01.spec.ts` (4/4 groen), `e2e/r02.spec.ts` (4/4 groen), `e2e/r04.spec.ts` (5/5 groen)
- Browsercontrole: lobby aanpassen, uitdelen (host/uitdeler/ander/tv), uitleg, eindlijst en 10 teams met lange namen op 390×844, 1920×1080 en 320 breed; console-errors: 0; horizontale scroll: nee.
- Screenshots: `docs/screenshots/r04/` (`01` t/m `11`). Oude screenshots in `r01`–`r03` ongewijzigd gelaten (`git restore`).

## Gewijzigde en nieuwe bestanden
- `src/game/types.ts` — `DrinkScope`, `DrinkAction.scope`/`playerIds`, `Reveal.claimOk`/`perfectTo`, `GameState.turnDrinks`/`drinkers`, `tvGiveSips`.
- `src/game/rules.ts` — `validateEditName`, uitgebreide `drinkRules` (`amount`, `when`), `WATER_NOTE` verwijderd.
- `src/game/engine.ts` — `hasOpenGives`, `syncDrinkTimer`, `revertDrinks`, `autoAssignTwoPlayerGives`, aangepaste `proceed`, `giveSips`, `flipVerdict`, `flipClaim`, `removePlayer`, `handleJoin` en `migrate`.
- `src/tv/useTvGame.ts` — `giveSips` (`tvGiveSips`) noodknop toegevoegd.
- `src/phone/PhoneApp.tsx` — lobby aanpassen (`Waiting`), host-uitdeelblok en geblokkeerde Doorgaan (`ProceedAct`), `playerIds`-filter (`PhoneDrinkBanner`), `.legend`-uitleg (`explainPhone`), eindlijst-subtitel (`SipList`).
- `src/tv/TvApp.tsx` — tv-uitdeelknoppen en geblokkeerde Doorgaan (`waitProceed`), voorwaarden in `.udrules` (`Explain`), eindlijst-subtitel (`Overview`), `WATER_NOTE` weg.
- `src/ui/styles.css` — ronde-04 klassen (`.edit`, `.li.mine`, `.err`, `.openg`, `.legend`, `.tvgive`, `.tv10 .tvgive`), `.water` verwijderd.
- `src/game/__tests__/r04.test.ts` — nieuwe unit-tests (voorbeelden 1–7, alle randgevallen uit Plancontrole, 210 potjes simulatie).
- `e2e/r04.spec.ts` — nieuwe schermtests (4 volledige potjes met eigen teller, lobby aanpassen, uitleg-check, 10 teams + screenshots).
- `src/game/__tests__/drinking-teams.test.ts`, `src/game/__tests__/host-tempo.test.ts`, `e2e/r01.spec.ts`, `e2e/r02.spec.ts` — bestaande tests bijgewerkt waar eis veranderde.
- `docs/screenshots/r04/` — 11 screenshots van alle gewijzigde schermen.
- `README.md`, `docs/r04-4-rapport.md` — bijgewerkt.

## Data en migraties
Geen Supabase-tabellen of migraties.

## Wat niet lukte
Niets.

## Kon ik niet (voor Claude Code)
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| Eén potje met echte telefoons en Spotify | — | Alleen nep-speler en lokale tabbladen beschikbaar | Josse na het live zetten |

## Suggesties (niet gebouwd)
- Eventueel een korte toast "Aangepast" tonen na het opslaan van naam/kleur in de lobby (zoals in het interactieve prototype, maar buiten de eisen).
