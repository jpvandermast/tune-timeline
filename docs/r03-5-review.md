# Review ronde 03: pauze met groot kaartje na de onthulling

*Uitgevoerd en gecontroleerd door Claude Code · 2026-12-21 · maatstaf: `docs/r03-1-eisen.md`*

## Samenvatting

Na elke onthulling staat het kaartje nu groot op de tv en op alle telefoons. Zonder slokken 10 seconden met aftelling, met slokken tot de host "Doorgaan" tikt.

Testresultaat: `npm run build` groen · `npm test` 262 tests groen · `npm run e2e` 24 schermtests groen, waarvan 3 nieuw in `e2e/r03.spec.ts`; de Supabase-test is overgeslagen (staat standaard uit). Screenshots: `docs/screenshots/r03/`.

## Per eis

| Eis | Gehaald | Hoe gecontroleerd |
|---|---|---|
| **A1** zonder slokken 10 s, met aftelling op de tv | ja | Vitest: goed, mis, gestolen en drankspel aan zonder slokken, telkens precies 10 s; Playwright; screenshots 01, 08 |
| **A2** alleen de host kan eerder door (en de tv-noodknop) | ja | Vitest en Playwright: geen knop bij anderen, een zelf verstuurde "Doorgaan" wordt genegeerd; screenshots 02–04 |
| **A3** eerst het oordeel van de host, dan dezelfde 10 s | ja | Vitest (Original en Pro, goed en fout); Playwright; screenshots 05–07 |
| **B1** met slokken wachten zonder timer, kaartje blijft groot | ja | Vitest (2 minuten) en Playwright (11 s); screenshots 11–15, 21–25 |
| **B2** nooit wachten én 10 s | ja | Vitest en Playwright: na "Doorgaan" direct de volgende beurt |
| **C1** groot kaartje op de tv na de animaties, niets afgekapt | ja | Playwright: animatie eerst; langste titel en langste artiest uit de echte nummerlijst passen; screenshots 05, 11 |
| **C2** elke telefoon hetzelfde grote kaartje | ja | Playwright: host, actieve speler, andere speler en toeschouwer; screenshots 02–09 |
| **C3** goed/fout, stelen en slokken zichtbaar, geen overlap | ja | Playwright meet overlap en afkappen met 10 spelers en 10 teams, tot 9 slokmeldingen tegelijk |
| Laatste beurt van de ronde: pauze, dan tussenstand | ja | Vitest en Playwright |
| Winnende beurt: pauze, dan winnaar | ja | Vitest en Playwright |
| Hostpauze of tv herladen tijdens de 10 s | ja | Vitest en Playwright |
| Host weggevallen: 10 s lopen af; bij slokken tv-noodknop | ja | Vitest en Playwright |

## Keuzes die ik zelf maakte

1. **De 10 seconden beginnen na de animatie** (3,2 s), zodat het grote kaartje echt 10 seconden staat. Van omdraaien tot volgend scherm is het dus ruim 13 seconden.
2. **Bij slokken verschijnt "Doorgaan" na 3,2 in plaats van 5 seconden**, tegelijk met het grote kaartje.
3. **Tv herladen: de aftelling begint opnieuw bij 10**, omdat niet bekend is hoe lang de tv weg was. Na een hostpauze loopt de resterende tijd wel verder.
4. **De tijdlijn verdwijnt tijdens de pauze** van de tv. Daar staat nu het grote kaartje, met ernaast de uitslag en wie er stal.
5. **Veel slokken bij teams:** boven 3 meldingen toont de tv alleen teamnamen; de leden staan op de telefoons.
6. **De muziek** stopt nog steeds aan het einde van de beurt. Omdat de beurt langer duurt, hoor je het nummer dus ook langer.
7. **Uitslag omdraaien van titel + artiest** (hostmenu) tijdens de pauze start de 10 s opnieuw.

## Aangepaste bestaande tests

Alleen wachttijden: de onthulling zonder slokken (was 5 s) en de uitslag van het oordeel (was 2,5 s) duren nu langer. Dit raakt `engine`, `phase3`, `tokens` en `host-tempo` (Vitest) en `r01` en `tokens` (Playwright).

## Niet te testen (zelf proberen)

- Echte telefoons met Spotify, en leesbaarheid van het kaartje vanaf de bank.

## Suggesties (niet gebouwd)

- De geschatte speelduur in de lobby rekent nog met de oude, kortere onthulling (ongeveer 8 seconden per beurt zonder slokken).
