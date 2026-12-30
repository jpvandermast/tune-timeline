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
  - `DrinkAction` krijgt optioneel `scope?: 'place' | 'steal' | 'claim' | 'perfect' | 'standings'`: `place` = Mis, Niemand goed, Mis & gestolen, Gestolen-uitdelen; `steal` = Mislukte steal; `claim` = Titel/artiest fout; `perfect` = Perfecte beurt; `standings` = Laatste plek, Gelijke stand. Zie "Omdraaien: de vaste regel".
  - `DrinkAction` krijgt bij `kind: 'all'` ook `playerIds: string[]`: voor wie "iedereen" gold. Terugdraaien en de telefoon ("Neem 1 slok") gebruiken die lijst, niet de spelers van nu.
  - Het `id` van een drankactie wordt `d:${s.version}:${s.drinks.length}`. Met `s.now` erin kan een straf na omdraaien hetzelfde id krijgen als een oude, en dan telt een late tik op de verkeerde.
  - `Reveal` krijgt optioneel `claimOk?: boolean | null` (gezet in `closeObjection` en `flipClaim`), zodat we in de tussenstand nog weten of een Original-claim goed was, en `perfectTo?: string | null`: aan wie de perfecte beurt is uitgedeeld.
  - `GameState` krijgt `turnDrinks: DrinkAction[]`: de drankacties van de laatste beurt die niet meer in beeld zijn. `endTurn` vult hem bij de overgang naar `standings`; `beginTurn`, `deal`, `win` en `toLobby` maken hem leeg.
  - `GameState` krijgt `drinkers: { turn: string[]; standings: string[] }`: wie er meedeed toen de beurt werd onthuld en toen de tussenstand begon. Omdraaien rekent alleen met die spelers (min wie intussen weg is). Zo krijgt een late instapper nooit slokken bij of af voor iets van vóór zijn komst.
  - `GameEvent` krijgt `{ type: 'tvGiveSips'; drinkId: string; targetId: string; now: number }` (alleen tv-noodknop, nooit in `PHONE_INTENTS`).
- **Schermopbouw:** exact volgens `docs/ontwerp/r04-ontwerp.html` (telefoon: aanpassen in lobby, open uitdeelblok bij host, 2-teams weergave, vernieuwde eindlijsttekst, uitleg als `.legend`-lijst; tv: open uitdeelknoppen en geblokkeerde `Doorgaan (tv)` in onderbalk, kortere voorwaarden in `.udrules`, eindlijsttekst).

## Fases
- Fase 1 (alles in één keer): A1–A5, B1–B7, C1–C5, D1–D4, E1–E6.

## Aanpak in gewone taal
Alle spelregels blijven op één plek: de pure spelmotor op de tv (`src/game/engine.ts`). We zorgen eerst dat de motor waterdicht telt: doorgaan is geblokkeerd zolang er nog slokken uitgedeeld moeten worden, de host en de tv mogen mee-aantikken, bij 2 spelers gaan slokken direct naar de ander, en bij omdraaien (ook in de tussenstand) worden eerst de oude straffen exact van de teller afgehaald en daarna de nieuwe opgeteld. Daarna maken we het aanpassen van naam, teamleden en kleur in de lobby veilig (geen lege of dubbele namen, geen bezette kleur, ook leegmaken van teamleden). Vervolgens werken we de schermen op telefoon en tv bij volgens het ontwerp, inclusief de duidelijkere uitleg zonder de waterzin. Tot slot bewijzen we dat de teller altijd klopt met een snelle simulatie van 200+ willekeurige potjes én een echte browsertest met meerdere tabbladen.

## Stappen
| # | Stap | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 1 | Spelmotor: uitdelen blokkeren, host/tv laten aantikken, 2-spelers auto-toewijzen, `removePlayer` (ook de speler die aan de beurt is) + `migrate` | B1–B7, C1, C5 | `src/game/types.ts`, `src/game/engine.ts`, `src/tv/useTvGame.ts` | `npm test` (nieuwe unit-tests + bestaande tests uit "Aanpassen bestaande tests") |
| 2 | Spelmotor: `flipVerdict` en `flipClaim` volgens "Omdraaien: de vaste regel", met timer, pauze en winst in de tussenstand | C2, C3, B7 | `src/game/types.ts`, `src/game/engine.ts` | `npm test` (5 voorbeelden + 2× omdraaien + alle gevallen uit de vaste regel) |
| 3 | Spelmotor: naam, teamleden (ook leeg) en kleur aanpassen in alleen de lobby, met dubbele-naam- en kleurcheck | A2–A5 | `src/game/engine.ts` | `npm test` (unit-tests A2–A5, race condition, spel start tijdens bewerken) |
| 4 | Regels & uitleg: `WATER_NOTE` weg (ook de css-klasse `water`), `drinkRules` uitbreiden volgens de tabel "Teksten van de uitleg" | D1–D4, C5 | `src/game/rules.ts` | `npm test` (alle niveaus × drankniveaus) |
| 5 | Telefoon & tv UI + CSS: lobby aanpassen, uitdelen (host/uitdeler/ander/tv), 2 teams, eindlijsttekst, uitleg-lijst en tv-uitleg | A1–A5, B1–B6, C4, D1–D4 | `src/phone/PhoneApp.tsx`, `src/tv/TvApp.tsx`, `src/ui/styles.css` | `npm run build` + bestaande e2e bijwerken waar eis veranderde (`e2e/r02.spec.ts`, `e2e/r01.spec.ts`) |
| 6 | Simulatie (200+ potjes) + browsertest volgens "Opzet van onderdeel E" + browsercheck op 390×844, 1920×1080 en 320 breed + screenshots in `docs/screenshots/r04/` | E1–E6 | `src/game/__tests__/r04.test.ts`, `e2e/r04.spec.ts`, `docs/r04-4-rapport.md`, `README.md` | `npm run build`, `npm test`, `npm run e2e`, browsercheck (0 console-errors, 10 teams lange namen). De oude e2e-tests schrijven over `docs/screenshots/r01` t/m `r03`: zet die daarna terug met `git restore docs/screenshots/r01 docs/screenshots/r02 docs/screenshots/r03` en commit ze niet. |

## Opzet van onderdeel E
**Browsertest (`e2e/r04.spec.ts`), 4 potjes, doel 6, `snel=1`, elk met een eigen ruime `test.setTimeout`:**

| Potje | Komt er zeker in voor |
|---|---|
| 2 teams, Medium, Original | Mis, Niemand goed, Perfect (vanzelf naar de ander), Titel fout, Gelijke stand |
| 3 teams, Veel, Original | Gestolen (uitdelen door de speler), Foute steal, Perfect (uitdelen door de host), titel + artiest omgedraaid |
| 4 losse spelers, Extreem, Original | Gestolen (uitdelen vanaf de tv), Laatste, uitslag omgedraaid bij het grote kaartje en in de tussenstand |
| 3 spelers, Pro | Foute titel kost de kaart (Mis + Niemand goed), Perfect, Foute steal |

- De eerste beurten volgen dit script, daarna legt iedereen goed tot er een winnaar is. Controleer aan het eind dat elke straf en elke manier van uitdelen echt voorkwam.
- **Eigen lijst (E2):** lees vlak vóór elke "Doorgaan" de drankregels van de tv en van elke telefoon. Vergelijk ze met elkaar en schrijf ze op per speler. Per scherm één keer, op het laatste moment: dan is omdraaien bij het grote kaartje al verwerkt.
- Bij omdraaien in de tussenstand streept de test eerst zijn eigen regels "Mis!", "Niemand goed!" en "Perfecte beurt" van die beurt door, en leest daarna het scherm opnieuw. Nooit `stats.sips`, `players[].sips` of `__tt().drinks` gebruiken.
- **E4:** lees op het uitleg-scherm de aantallen en vergelijk elke straf die valt met dat getal.
- Eindlijst op tv en elke telefoon naast de eigen lijst; dat is ook de tabel voor E6.

**Snelle simulatie (`r04.test.ts`), minstens 200 potjes met een vaste seed:** 2, 4 en 10 spelers, alle niveaus en drankniveaus, met willekeurig stelen, claimen, uitdelen (speler, host, tv), omdraaien, late instappers, weghalen en tv herladen.
- Zelfde soort eigen lijst, uit `toPublic(...).drinks` vlak vóór Doorgaan. Vergelijk aan het einde met `sipRows`.
- Bij omdraaien ook vergelijken met een kopie van het spel van vóór de beslissing, waarin de uitslag meteen zo was. Sla dit over als een steler zelf goed zat (zie "Keuzes en aannames").
- Na elke actie: niemand onder 0, geen open uitdeelbeurt verdwenen behalve door weghalen, en het spel komt altijd bij een winnaar.

## Data (Supabase)
Geen nieuwe tabellen of migraties. Alleen het bestaande realtime-kanaal (geen wijziging aan `PHONE_INTENTS`, want `tvGiveSips` blijft alleen lokaal op de tv en aanpassen gebruikt de bestaande `join`-intent).

## Omdraaien: de vaste regel (C2, C3)
Eén hulpfunctie doet het rekenwerk voor `flipVerdict` en `flipClaim`. Niet per geval apart uitschrijven.

1. **Terugdraaien** haalt een straf uit `s.drinks` of `s.turnDrinks` én van `stats.sips`: `drink` bij `playerId`, `all` bij iedereen in `playerIds`, `give` alleen als er al een `targetId` is (bij dat doel). Wie uit het spel is, slaan we over.
2. **`flipVerdict`** draait `place`, `perfect` en (in de tussenstand) `standings` terug. `steal` en `claim` blijven staan: die hangen niet van de plaatsing af. Daarna opnieuw: mis → Mis + Niemand goed; goed → Perfecte beurt, maar alleen in Pro/Expert of als `claimOk === true`.
3. **`flipClaim`** draait `claim` en `perfect` terug. Daarna opnieuw: fout → Titel/artiest fout; goed én `r.correct` → Perfecte beurt; goed maar kaart mis → niets.
4. **Perfecte beurt die terugkomt:** was hij al uitgedeeld (`perfectTo`) en is die speler er nog, dan gaan de slokken meteen weer naar hem. Anders klopt "twee keer omdraaien geeft hetzelfde" niet. Bij 2 spelers geldt B6.
5. **In de tussenstand:** nieuwe beurtstraffen komen in `s.drinks`, dus in beeld, samen met de opnieuw berekende tussenstandstraf. Ongewijzigde straffen (`steal`, `claim`) blijven in `turnDrinks` en komen niet nog eens in beeld, want die zijn al gedronken. Een volgende keer omdraaien kijkt in beide lijsten.
6. **Omdraaien in de tussenstand levert de winnende kaart op:** in een spel dat meteen goed was, kwam er geen tussenstand. Dus geen `standings`-straf, en zowel "Doorgaan" als de timer gaat naar `win` in plaats van `beginTurn`. Een open Perfecte beurt moet eerst uitgedeeld zijn. Nu speelt de motor in dat geval eerst nog een hele beurt.

Timer en wachten na omdraaien:

| Waar | Er staan slokken | Er staan geen slokken |
|---|---|---|
| Onthulling, animatie loopt nog (`cardPause` uit) | timer niet aanraken | timer niet aanraken |
| Oordeel nog open | geen timer, `waitProceed` blijft uit | hetzelfde |
| Groot kaartje (onthulling of oordeel) | `waitProceed`, geen deadline | 10 s (`TIMES.cardPause`), `waitProceed` uit |
| Tussenstand | `waitProceed`, geen deadline | bestaande `TIMES.standings` |
| Spel op pauze (de host mag dan omdraaien) | `pausedRemaining = null`, `waitProceed` aan | zet `pausedRemaining` op de nieuwe tijd, niet `deadline` |

Die laatste rij is nodig: hervatten zet `deadline = pausedRemaining`. Zonder deze regel blijft de tussenstand na hervatten voor altijd staan.

## Uitdeler uit het spel halen (bijzondere situatie)
- Bij een perfecte beurt is de uitdeler altijd degene die aan de beurt is. `removePlayer` weigert die nu ("Even wachten tot deze beurt klaar is."), dus de eis zou niet werken.
- Nieuw: staat het grote kaartje er (`cardPause`), dan mag de host hem wel weghalen. Zijn open `give` vervalt en het spel gaat meteen naar de volgende beurt of de tussenstand. Tijdens de animatie en bij een open oordeel blijft de weigering.
- Volgorde: bepaal eerst of dit de laatste beurt van de ronde was (`(turnIndex + 1) % n === startIndex`), haal dan de speler weg en schuif `startIndex` mee. De volgende speler staat nu op dezelfde plek in de lijst. Dus niet `endTurn` aanroepen op een al verkorte lijst (slaat iemand over) en ook niet vóór het weghalen (dan kan de weggehaalde speler winnen of als laatste meetellen).
- Is het spel op pauze, dan gaat de pauze eraf, net als bij `skipTurn`.
- Een andere uitdeler (de steler) weghalen: alleen zijn open `give` vervalt. Al uitgedeelde slokken blijven bij de ontvanger staan. Een straf voor de weggehaalde speler zelf verdwijnt uit beeld.
- Daarna: bij 2 overgebleven spelers B6 toepassen op wat nog openstaat, en de timer bijwerken volgens de tabel hierboven.
- In de tussenstand: is de speler van de laatste onthulling weg, zet `s.reveal = null` zodat omdraaien niet meer kan.

## Naam aanpassen: afspraken tussen telefoon en tv (A2–A5)
- Alleen in fase `lobby`. In `explain` negeert de tv een wijziging van een bestaande speler (nu mag dat nog).
- `members` ontbreekt in het bericht → niets wijzigen (zo houden leden hun naam als teams uit staan). `members` is een lijst, ook een lege → vervangen of verwijderen. `cleanMembers` maakt van allebei nu `undefined`, dus dat moet uit elkaar. De telefoon stuurt bij aanpassen met teams aan altijd de lijst mee.
- Is de naam gelijk aan de huidige naam, sla dan inkorten en de dubbel-controle over. Een teamnaam van 14 letters wordt anders afgekapt op 10 als teams uit staan en iemand alleen zijn kleur wijzigt.
- Controleer dubbel ná het inkorten, zonder op hoofdletters te letten.
- **Nieuw instappen krijgt geen dubbele-naam-controle.** A5 zegt: instappen blijft werken zoals nu.
- De telefoon controleert leeg en dubbel zelf met dezelfde hulpfunctie uit `rules.ts` en toont de tekst in `.err`. Weigert de tv alsnog, dan blijft het formulier open met de melding. Het sluit pas als de status van de tv de nieuwe gegevens toont. Werk na opslaan ook `tt:name` in `localStorage` bij.

## Teksten van de uitleg (D2–D4)
`drinkRules` houdt `icon`, `label` en `text` (regel in de lobby) en krijgt `amount` en `when` erbij. Het uitleg-scherm op de telefoon en de tv gebruiken `amount` + `when`. Alle getallen komen uit `SIPS`.

| Straf | `when` | `amount` |
|---|---|---|
| Mis | Original: "Kaart op de verkeerde plek" · Pro: "Plek of titel + artiest fout" · Expert: "Plek, jaar of titel + artiest fout" | miss |
| Niemand goed | "Mis en niet gestolen: iedereen, bovenop Mis" | allen nobody |
| Gestolen | "Jij drinkt, de steler deelt {thiefGives} uit" | stolen |
| Foute steal | "Je steal was fout, of de ander lag goed" | failedSteal |
| Perfect | Original en Pro: "Plek én titel + artiest goed" · Expert: "Plek, jaar én titel + artiest goed" | {perfect} uitdelen |
| Titel fout (alleen Original) | "Alleen als je titel + artiest aanzette" | claimWrong |
| Laatste | "Na elke ronde: minste kaarten, bij gelijk minste tokens" | last |
| Gelijke stand | "Na elke ronde, als iedereen gelijk staat" | allen tie |

Het ontwerp laat de voorwaarde bij "Foute steal" en "Titel fout" leeg, maar D2 vraagt hem bij elke straf.

## Uitdelen op het scherm (B1–B4)
- Is de host zelf de uitdeler, dan ziet hij alleen zijn eigen uitdeelblok, niet ook nog "Hardop gezegd?".
- Geef de knoppen van host en tv een eigen `data-testid` (`host-geef-<naam>`, `tv-geef-<naam>`), naast het bestaande `geef-slok-<naam>`.
- De melding na het uitdelen noemt de uitdeler, niet wie tikte: "Kookabura geeft 2 slokken aan De Hits".
- Er ontstaat per beurt hooguit één uitdeelbeurt. Meer tegelijk (B4) komt alleen uit een bewaard spel; test dat met een klaargezette status.
- Met 10 teams staan er 9 namen: op de telefoon scrolt het uitdeelblok en blijft Doorgaan in beeld, op de tv passen ze in de onderbalk.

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
- **Stap 2 (Host kiest `flipClaim` → Goed):** `A` krijgt +1 token (wordt 3). `claim` en `perfect` worden teruggedraaid (`A −2`); omdat `r.correct === true` komt `Perfecte beurt! Deel uit` (`scope: 'perfect'`, `give`, 3 slokken door `A`, `targetId: null`) erbij. Eventuele andere onthullingsslokken (bv. foute steals) blijven onaangeroerd.
  - **Teller:** `A: 6, B: 4, C: 5`. `waitProceed = true`, Doorgaan wordt weer grijs (`"Eerst nog uitdelen"`).
- **Stap 3 (`A` tikt `B` aan):** `d.targetId = B`, `B` krijgt +3. **Teller:** `A: 6, B: 7, C: 5`. Doorgaan actief.
- **Stap 4 (Extra: host kiest `flipClaim` nogmaals ná uitdelen → terug naar Fout):** `B −3` (omdat `give` al `targetId = B` had), `A +2`, token −1. **Teller:** `A: 8, B: 4, C: 5` (exact als stap 1).
- **Stap 5 (host kiest `flipClaim` nog een keer → weer Goed):** `A −2`, token +1. `perfectTo` is `B`, dus de 3 slokken gaan meteen weer naar `B`; niet opnieuw kiezen. **Teller:** `A: 6, B: 7, C: 5` (exact als stap 3), Doorgaan actief.
- **Test:** unit-test die `flipClaim` test vóór en ná het uitdelen, met controle op geblokkeerde `proceed` en gelijke teller na 2× omdraaien.

### 6. Omdraaien in de tussenstand na een late instapper (C2, C3)
- **Situatie halverwege:** 3 teams op Medium Original, einde ronde 1, `A` mis zonder steal. Kaarten `A: 1, B: 2, C: 2`. Teller ná de tussenstand: `A: 3` (Mis 1, Niemand goed 1, Laatste 1), `B: 1`, `C: 1`. Daarna stapt `D` in met 1 kaart en teller 0.
- **`flipVerdict` → `A` goed:** Mis, Niemand goed en Laatste eraf voor `A`, `B`, `C`. De tussenstand rekent alleen met `drinkers.standings` = `A, B, C`: allemaal 2 kaarten en gelijke tokens → `Gelijke stand!` +1 voor die drie. **Teller:** `A: 1, B: 1, C: 1, D: 0`. Zonder `drinkers` was `D` laatste geworden.
- **Nogmaals omdraaien:** `A: 3, B: 1, C: 1, D: 0`.

### 7. Omdraaien in de tussenstand levert de winnende kaart op (C2, B7)
- **Situatie halverwege:** doel 6, `A` heeft 5 kaarten en legt mis als laatste van de ronde. Medium Original, geen claim, geen steals. Teller vóór de beurt `A: 4, B: 3, C: 2`; `C` heeft de minste kaarten. In de tussenstand: `A: 6, B: 4, C: 4` (Laatste +1 voor `C`).
- **`flipVerdict` → `A` goed (6 kaarten):** beurtstraffen en Laatste eraf, geen nieuwe tussenstandstraf. **Teller:** `A: 4, B: 3, C: 2`. Doorgaan of de timer → `win`, `A` wint, `C` trekt de bak.
- **Nogmaals omdraaien vóór Doorgaan:** `A: 6, B: 4, C: 4`, en Doorgaan geeft weer een gewone beurt.

### Overige lastige regels (kort)
| Eis | Situatie halverwege | Wat verandert er | Uitkomst ervoor → erna | Vastgelegd of steeds berekend | Test |
|---|---|---|---|---|---|
| B6 / Bijz. | 3 spelers (`A, B, C`), `B` heeft open `give` (2) én `C` heeft open `give` (2) | Host verwijdert `B` (`removePlayer`) | 2 open `give`s → `B`'s `give` vervalt; omdat er 2 spelers (`A, C`) overblijven gaat `C`'s `give` via B6 direct naar `A` (+2) | `s.drinks` en `stats.sips` direct bijgewerkt | unit-test `removePlayer` tijdens open uitdelen (vervallen + B6 + terug naar timer als geen slokken meer) |
| A4 / A5 | Lobby: `A` ("Josse", geel) en `B` ("Sanne", oranje) | `B` kiest "josse" of kiest tegelijk met `C` kleur roze; of host start spel terwijl `B` bewerkt | Dubbele naam/kleur → atomisch afgewezen met melding, `B` houdt oude naam/kleur. Start tijdens bewerken → fase wordt `explain`, niet-opgeslagen wijziging vervalt | Spelergegevens in `s.players`; uniekheid bij elke `join` berekend | unit-test `handleJoin` (leeg, hoofdletter-ongevoelig dubbel, kleur bezet, leden leegmaken, na `start` genegeerd) |

## Keuzes en aannames
- **Atomisch opslaan bij naam/kleur aanpassen:** als naam leeg/dubbel is óf de kleur net door een ander is gekozen, wordt de hele wijziging afgewezen met de juiste melding (kleur: de bestaande "Die kleur is net gekozen. Kies een andere.") zodat een speler niet half bijgewerkt wordt.
- **Omdraaien van goed naar mis herkent geen steal:** de uitslag wordt "mis en niet gestolen". Een steal die verloren was, blijft verloren en houdt zijn straf, ook als die steler achteraf goed zat (kan vooral in Pro/Expert). Zo werkt de kaart nu ook. Alleen omdraaien als er wél gestolen is blijft geweigerd.
- **`flipVerdict` tijdens de korte onthullingsanimatie (vóór `cardPause`):** past `s.drinks` en `stats.sips` meteen aan, maar laat de lopende 3,2 s / 5 s animatietimer doorlopen zodat `afterReveal` daarna vanzelf kiest tussen wachten of 10 s pauze.
- **`tvGiveSips` in `useTvGame.ts`:** volgt exact hetzelfde veilige patroon als `tvProceed`/`tvJudge` (alleen lokaal vanaf de tv-pagina, nooit via `PHONE_INTENTS`).
- **Oude opgeslagen spellen (vóór ronde 04):** `migrate` vult `turnDrinks` en `drinkers` aan en leidt `scope`, `playerIds` en `claimOk` af. Een oud spel dat in de tussenstand stond, weet niet meer wat er bij de onthulling viel: zet daar `s.reveal = null`, zodat omdraaien niet kan in plaats van verkeerd te tellen. Een open `give` buiten onthulling, oordeel of tussenstand vervalt (is nooit geteld). Met 2 spelers gaat een open `give` meteen naar de ander. `migrate` draait bij elke herlaadbeurt, dus een tweede keer mag niets veranderen.
- **Aanpassen bestaande tests (alleen waar de eis veranderde, elk met reden in het rapport):**
  - `host-tempo.test.ts`: "A4: Doorgaan mag terwijl uitdelen nog openstaat" (B1) en "C5: plaatsing omdraaien … wachten blijft" (geen slokken meer → 10 s; staat niet in de lijst van de opdracht, maar volgt uit "Bijzondere situaties").
  - `drinking-teams.test.ts`: uitdelen met 2 spelers gaat nu vanzelf (B6).
  - `e2e/r01.spec.ts`: Doorgaan na de perfecte beurt van Josse, eerst uitdelen (B1).
  - `e2e/r02.spec.ts` en waar nodig `r02.test.ts`: watertekst en uitleg (D1, D2).
  - Faalt er een andere test, dan is dat eerst een fout in de code, niet in de test.

## Wat ik niet kan doen
- Een potje met echte telefoons en echte Spotify-weergave (blijft voor Josse na het live zetten, zie `docs/r04-1-eisen.md`).

## Plancontrole
**Oordeel: akkoord na aanpassing** (Claude Code, 30 december 2026)

De vijf voorbeelden zijn nagerekend en de tellers kloppen. De tellingen hierboven zijn op papier gecontroleerd tegen `src/game/engine.ts`; er is nog niets gebouwd. De 262 bestaande unit-tests waren groen vóór het bouwen.

**Wat ik veranderde en waarom**
1. Eén vaste regel voor omdraaien, met een fijnere `scope`. Met `'turn'` zouden mislukte steals in de tussenstand een tweede keer in beeld komen.
2. Uitgedeelde perfecte beurt onthoudt de ontvanger. Anders gaf twee keer omdraaien een andere teller (C2).
3. Late instappers: "iedereen" en "laatste" rekenen met wie er toen was. Anders kon iemand slokken krijgen, of onder nul komen, voor iets van vóór zijn komst.
4. Winnende kaart door omdraaien in de tussenstand: meteen winst, geen straf voor de laatste plek.
5. Omdraaien tijdens pauze: het spel liep na hervatten vast.
6. Uitdeler weghalen: bij een perfecte beurt weigerde de app dat altijd.
7. Dubbele-naam-controle bij nieuw instappen geschrapt (tegen A5). Leden leegmaken, naam behouden en fase `explain` uitgewerkt.
8. Teksten van de uitleg en de opzet van de tests uitgeschreven; twee vergeten bestaande tests benoemd.

**Deze tests moeten er zeker komen** (elk start halverwege)
- Voorbeelden 1 t/m 7, met de teller na elke stap.
- Omdraaien ná uitdelen, 1×, 2× en 3×, met `flipClaim` én met `flipVerdict`.
- `flipVerdict` bij een goedgekeurde en een afgekeurde claim, en in Pro/Expert; ook met een mislukte steal erbij, die blijft staan.
- Omdraaien tijdens de animatie, bij een open oordeel en tijdens pauze, daarna hervatten: het spel loopt door.
- Uitdeler die aan de beurt is weghalen: midden in de ronde, als laatste van de ronde, als beginner van de ronde, en als hij de winnende kaart had. De juiste speler is daarna aan de beurt en de ronde telt goed.
- Van 3 naar 2 spelers met een open uitdeelbeurt; tv herladen met een open uitdeelbeurt; bewaard spel van vóór deze ronde in elke fase.
- `proceed` en `tvProceed` met een open uitdeelbeurt, ook in de tussenstand; `giveSips` door een andere speler, aan de uitdeler zelf, en twee keer.
- Naam: alleen kleur wijzigen met een te lange of al dubbele eigen naam; leden leeg; `members` niet meegestuurd; na de start genegeerd.
