# Eisen ronde 03: pauze met groot kaartje na de onthulling

*App: tune-timeline · Datum: 2026-12-21 · Opgesteld met Josse in Claude chat*

## Afspraken voor deze ronde
- **Soort:** aanpassing van een bestaande app (live in gebruik)
- **Uitvoering:** in één keer, door Claude Code zelf (geen Antigravity)
- **Fasering:** niet van toepassing
- **Live zetten:** direct mergen (na geslaagde controles)
- **Branch:** r03-pauze-kaartje

## Doel
Zonder slokken gaat het spel na de onthulling nu meteen door, zodat je niet goed ziet welk nummer en welke artiest het was. Er komt een korte pauze met het kaartje groot in beeld.

## Gebruikers en apparaten
- Host en spelers/teams op hun telefoon (390×844); de tv als bord.

## Eisen (checklist)
### A. Pauze zonder slokken
- [ ] **A1** Als er na een beurt niets gedronken hoeft te worden (drankspel uit, of aan zonder slokken), blijft de onthulling 10 seconden staan. — *klaar als:* het volgende scherm na 10 s vanzelf komt, met een zichtbare aftelling op de tv.
- [ ] **A2** Alleen de host kan eerder doorgaan met "Doorgaan" op de telefoon (en de bestaande noodknop op de tv). — *klaar als:* andere spelers geen knop hebben en hun actie genegeerd wordt.
- [ ] **A3** Heeft iemand "titel + artiest" aangezet, dan beslist eerst de host zoals nu; daarna volgt dezelfde 10 seconden (in plaats van de korte uitslag van nu).

### B. Met slokken
- [ ] **B1** Moet er gedronken of uitgedeeld worden, dan wacht het spel zoals nu op "Doorgaan" van de host, zonder timer. Het kaartje blijft al die tijd groot in beeld.
- [ ] **B2** Nooit dubbel: op hetzelfde scherm komt niet eerst het wachten en daarna nog 10 seconden (of andersom).

### C. Groot kaartje
- [ ] **C1** Na het omdraaien (en de bestaande animaties) staat op de tv een duidelijk groter kaartje met jaartal, titel en artiest, leesbaar vanaf de bank. — *klaar als:* lange titels en artiestennamen niet worden afgekapt.
- [ ] **C2** Elke telefoon toont tijdens de pauze hetzelfde kaartje groot, voor alle spelers en niet alleen voor wie aan de beurt was.
- [ ] **C3** Goed/fout, stelen en de slokken blijven ook zichtbaar; niets overlapt, ook niet met 10 spelers of teams.

## Bijzondere situaties
- Laatste beurt van een ronde → eerst deze pauze, daarna de tussenstand zoals nu.
- Beurt waarmee iemand wint → eerst deze pauze, daarna het winnaarscherm.
- Pauze via het hostmenu of tv herladen tijdens de 10 seconden → de pauze blijft en loopt daarna verder.
- Host is weggevallen → de 10 seconden lopen gewoon af; bij slokken werkt de tv-noodknop.

## Stijl
- Bestaande stijl van Tune Timeline; teksten in het Nederlands.

## Niet doen (buiten deze ronde)
- Geen instelbare pauzeduur, geen nieuwe spelregels, geen wijziging in slokaantallen of in wanneer de muziek stopt.

## Randvoorwaarden
- **Data:** geen Supabase-wijzigingen.
- **Techniek:** bestaande stack blijft staan.

## Wat Josse (misschien) zelf moet doen
- Na het live zetten één potje proberen met echte telefoons en Spotify.
