# Review ronde 02: drankniveaus, slokkenoverzicht en willekeurige beginner

*Uitgevoerd en gecontroleerd door Claude Code · 2026-12-21 · maatstaf: `docs/r02-1-eisen.md`*

## Samenvatting

- **Drankspel** heeft nu Uit, Medium, Veel en Extreem. Alle aantallen staan in één tabel (`SIPS` in `src/game/rules.ts`), die ook de uitlegteksten vult.
- **Slokkenlijst** aan het einde op de tv en op elke telefoon, met "+ bak" bij de verliezer.
- **Wie begint:** oudste kaart (standaard) of willekeurig, met een loting op de tv.

Testresultaat: `npm run build` groen · `npm test` 241 tests groen (9 bestanden) · `npm run e2e` 21 schermtests groen, waarvan 4 nieuw in `e2e/r02.spec.ts`; de Supabase-test is overgeslagen (staat standaard uit). Screenshots: `docs/screenshots/r02/`.

## Per eis

| Eis | Gehaald | Hoe gecontroleerd |
|---|---|---|
| **A1** host kiest Uit/Medium/Veel/Extreem, tv toont het | ja | Vitest (speler genegeerd, alleen in de lobby, ongeldig niveau genegeerd); Playwright; screenshots 01, 02 |
| **A2** slokken volgens de tabel | ja | Vitest speelt elke straf op elk niveau na en vergelijkt met de letterlijk overgenomen tabel |
| **A3** uitleg toont de aantallen van het niveau | ja | Vitest (uitleg = tabel); Playwright op tv-uitleg en telefoon; screenshots 02–05 |
| **A4** "Water of overslaan mag altijd" bij Extreem | ja | Playwright: lobby en uitleg, tv en telefoon; niet zichtbaar bij Medium en Veel |
| **A5** moment van de straffen en "Doorgaan" ongewijzigd | ja | Tests van ronde 01 groen (alleen de naam van de knop "Aan" werd "Medium"); alleen getallen vervangen in de spelmotor |
| **B1** slokkenlijst op de tv, meeste bovenaan, bak met aantal | ja | Vitest (volgorde); Playwright met 10 spelers en 10 teams; screenshots 13, 23 |
| **B2** hele lijst op elke telefoon, eigen rij gemarkeerd | ja | Playwright als winnaar/host, verliezer en gewone speler; past zonder scrollen op 390×844; screenshots 14–16, 24–26 |
| **B3** teamnaam, leden en "per teamlid" | ja | Playwright: niets afgekapt, ook niet met drie namen van 12 tekens |
| **B4** geen lijst met drankspel uit | ja | Vitest en Playwright (tv en telefoon) |
| **C1** keuze oudste kaart (standaard) of willekeurig | ja | Vitest en Playwright; screenshot 02 |
| **C2** loting van 2–3 s die stopt bij de echte beginner | ja | Loting duurt 2,5 s. Vitest: eerste beurt en rondetelling vanaf de gelote speler, eerlijke verdeling over 2000 potjes; screenshots 06, 08 |
| **C3** teksten kloppen bij willekeurig | ja | Playwright op tv, telefoon en uitleg-scherm; screenshots 04, 05, 07, 09 |
| **C4** "Nog een potje": keuze blijft, opnieuw loten | ja | Vitest (20 potjes) en Playwright |
| Oud bewaard spel met drankspel aan = Medium | ja | Vitest (`migrate`) |
| Tv herladen of pauze tijdens de loting | ja | Vitest en Playwright: zelfde beginner, spel loopt door |
| "Minder beweging" | ja | Playwright: geen enkele naam vóór de uitslag, daarna een korte fade |
| 10 spelers of teams passen op tv en 390×844 | ja | Playwright: niets buiten beeld, geen overlap, geen horizontale scroll, 0 console-errors |

## Keuzes die ik zelf maakte

1. **`drinking` (aan/uit) blijft bestaan, met `drinkLevel` ernaast.** Zo blijven oude bewaarde spellen en bestaande code vanzelf werken.
2. **Beginner ligt meteen vast.** De spelmotor loot bij het delen met de bestaande seed; de tv speelt daarna alleen de animatie af. Telefoons tonen de naam pas als de loting op de tv klaar is.
3. **Het deelscherm duurt bij loten 8 in plaats van 6 seconden**, zodat ook bij 10 spelers eerst alle kaarten liggen en de uitslag even blijft staan. Bij "oudste kaart" is er niets veranderd.
4. **Uitleg op de tv heeft meer vakjes**, omdat "laatste plek", "niemand goed" en "gelijke stand" niet meer altijd hetzelfde aantal hebben. "Titel fout" staat er alleen bij Original: bij Pro en Expert kost een foute titel de kaart zelf ("Mis").
5. **Eindoverzicht op de tv in drie kolommen** bij drankspel (ranglijst, slokken, prijzen). Het losse 🍺-getal in de ranglijst is weg, want dat staat nu in de slokkenlijst. Zonder drankspel is het scherm hetzelfde als eerst.
6. **Eindscherm op de telefoon** heeft bij drankspel een kleinere kop, zodat 10 rijen passen. De twee hostknoppen staan dan naast elkaar.
7. **Gelote speler verwijderd tijdens de loting:** de volgende speler begint en staat dan ook op het scherm.

## Aangepaste bestaande tests

- `drinking-teams.test.ts`: Mis van 2 naar 1 slok (Medium), dus samen met "niemand goed" 2 in plaats van 3.
- `e2e/r01.spec.ts`: knop "Aan" heet nu "Medium".

## Niet te testen (zelf proberen)

- Echte telefoons (iPhone en Android) met Spotify op de tv-pc, en leesbaarheid van de slokkenlijst op afstand.
- Of het tempo van de loting en de slokaantallen in de praktijk prettig zijn.

## Suggesties (niet gebouwd)

- Een geluidje bij het stoppen van de loting.
- `docs/concept-v2/CONCEPT.md` noemt nog alleen de oudste kaart als beginner.
