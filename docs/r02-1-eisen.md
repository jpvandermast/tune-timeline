# Eisen ronde 02: drie drankniveaus, slokkenoverzicht en willekeurige beginner

*App: tune-timeline · Datum: 2026-12-21 · Opgesteld met Josse in Claude chat*

## Afspraken voor deze ronde
- **Soort:** aanpassing van een bestaande app (live in gebruik)
- **Uitvoering:** in één keer, door Claude Code zelf (geen Antigravity)
- **Fasering:** niet van toepassing
- **Live zetten:** direct mergen (na geslaagde controles)
- **Branch:** r02-drankniveaus

## Doel
Josse wil per avond kiezen hoe zwaar het drankspel is, aan het einde zien hoeveel iedereen moest drinken, en als host kunnen kiezen dat een willekeurige speler of team begint.

## Gebruikers en apparaten
- Host en spelers/teams (max 10) op hun eigen telefoon (390×844); de tv als bord.

## Eisen (checklist)
### A. Drie drankniveaus
- [ ] **A1** De host kiest in de lobby bij Drankspel: Uit, Medium, Veel of Extreem. — *klaar als:* alleen de host kan dit wijzigen en de tv toont het gekozen niveau.
- [ ] **A2** Elk niveau gebruikt de slokken uit de tabel hieronder. — *klaar als:* elke straf per niveau het juiste aantal geeft.

| Straf | Medium | Veel | Extreem |
|---|---|---|---|
| Kaart mis | 1 | 3 | 6 |
| Niemand goed (iedereen) | 1 | 1 | 1 |
| Mis én gestolen | 2 | 4 | 7 |
| Steler deelt uit | 2 | 3 | 4 |
| Mislukte steal | 1 | 3 | 4 |
| Perfecte beurt: uitdelen | 2 | 3 | 4 |
| Titel/artiest fout | 1 | 2 | 3 |
| Laatste plek (na een ronde) | 1 | 2 | 3 |
| Gelijke stand (iedereen) | 1 | 1 | 2 |
| Einde van het spel | verliezer trekt een bak | idem | idem |

- [ ] **A3** De korte uitleg van de straffen (lobby en uitleg-scherm) toont de aantallen van het gekozen niveau.
- [ ] **A4** Bij Extreem staat in de lobby en op het uitleg-scherm: "Water of overslaan mag altijd". — *klaar als:* zichtbaar op tv en telefoon.
- [ ] **A5** Wanneer een straf valt blijft gelijk aan nu (ook "Doorgaan" door de host). Alleen de aantallen veranderen.

Richtwaarden achter de tabel (simulatie, 8 spelers, doel 8): gemiddeld per persoon ±2 / 3 / 4 glazen, verliezer ±3,5 / 5 / 6,5 glazen inclusief bak.

### B. Slokkenoverzicht aan het einde
- [ ] **B1** Het eindoverzicht op de tv heeft een duidelijke slokkenlijst per speler, of per team bij teams, meeste slokken bovenaan. — *klaar als:* ook wie de bak moet trekken staat erin met zijn aantal plus "bak".
- [ ] **B2** Elke telefoon toont aan het einde dezelfde hele lijst, met de eigen speler of het eigen team gemarkeerd.
- [ ] **B3** Bij teams staan de teamnaam en de leden erbij; het aantal geldt per teamlid (iedereen drinkt mee) en dat staat er kort bij.
- [ ] **B4** Met drankspel uit is er geen slokkenlijst.

### C. Willekeurige beginner
- [ ] **C1** De host kan in de lobby kiezen: "Wie begint: oudste kaart" (standaard) of "willekeurig".
- [ ] **C2** Bij "willekeurig" toont de tv na het delen een korte loting van 2–3 seconden langs de namen, die stopt bij de beginner. — *klaar als:* de beginner ook echt de eerste beurt heeft en de rondes vanaf hem tellen.
- [ ] **C3** Teksten die nu zeggen dat de oudste kaart begint, kloppen bij "willekeurig" (tv, telefoon, uitleg-scherm).
- [ ] **C4** Bij "Nog een potje" blijft de keuze staan en wordt opnieuw geloot.

## Bijzondere situaties
- Een bewaard spel van vóór deze ronde met drankspel aan → telt als Medium, geen foutmelding.
- Tv herladen of pauze tijdens de loting → dezelfde beginner blijft, het spel loopt door.
- "Minder beweging" aan → geen flitsende namen, alleen een korte fade naar de beginner.
- 10 spelers of teams → de lijsten passen op tv en 390×844.

## Stijl
- Bestaande stijl van Tune Timeline; teksten in het Nederlands.

## Niet doen (buiten deze ronde)
- Geen eigen aantallen instellen in de app, geen geschiedenis over meerdere avonden, geen uitsplitsing per soort straf.
- Geen functies toevoegen die hier niet staan.

## Randvoorwaarden
- **Data:** geen Supabase-wijzigingen (alleen het bestaande realtime-kanaal).
- **Techniek:** bestaande stack blijft staan.

## Wat Josse (misschien) zelf moet doen
- Na het live zetten één potje proberen met echte telefoons en Spotify.
