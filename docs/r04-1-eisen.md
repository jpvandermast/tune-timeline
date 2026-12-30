# Eisen ronde 04: slokken kloppen altijd, naam aanpassen in de lobby

*App: tune-timeline · Datum: 2026-12-30 · Opgesteld met Josse in Claude chat*

## Afspraken voor deze ronde
- **Soort:** aanpassing van een bestaande app (live in gebruik)
- **Uitvoering:** in één keer
- **Fasering:** niet van toepassing
- **Live zetten:** direct mergen (na geslaagde controles)
- **Plancontrole:** ja, omdat het om tellen gaat en een omgedraaide uitslag eerdere slokken verandert
- **Branch:** r04-slokken-en-naam

## Doel
Na een avond spelen klopte de slokkenlijst niet: team Josse had meer gedronken dan de 5 die er stonden. De teller klopt met het scherm, maar slokken die hardop worden uitgedeeld en niet aangetikt, vallen weg zodra de host doorgaat. Voortaan telt elke slok mee, en een test bewijst dat. Daarnaast kan iedereen in de lobby zijn naam aanpassen zonder het spel te verlaten.

## Gebruikers en apparaten
- Host en spelers of teams (2–10) op hun eigen telefoon (390×844); de tv (1920×1080) als bord.

## Eisen (checklist)
### A. Naam aanpassen in de lobby
- [ ] **A1** In de lobby staat bij je eigen regel de knop "Aanpassen". — *klaar als:* elke speler, ook de host, hem alleen bij zichzelf ziet.
- [ ] **A2** Je kunt je naam of teamnaam, de namen van de teamleden en je kleur wijzigen, met "Opslaan" en "Annuleren". Zonder teams zie je alleen naam en kleur. — *klaar als:* na opslaan de tv en alle telefoons het nieuwe tonen, je dezelfde speler blijft en de host host blijft.
- [ ] **A3** Een teamlid weghalen kan ook, tot en met alle namen leeg. — *klaar als:* de weggehaalde naam overal verdwenen is.
- [ ] **A4** Een lege naam kan niet ("Vul een naam in."). Een naam die een ander al heeft kan niet, hoofdletters maken niet uit ("Die naam is al gekozen. Kies een andere."). Je eigen naam ongewijzigd laten mag altijd. Bezette kleuren zijn doorgestreept.
- [ ] **A5** Aanpassen kan alleen in de lobby, ook na "Terug naar lobby". Instappen blijft werken zoals nu.

### B. Slokken uitdelen
- [ ] **B1** Zolang er slokken uitgedeeld moeten worden, kan de host niet doorgaan. De knop is grijs met "Eerst nog uitdelen". — *klaar als:* ook een zelf verstuurde "Doorgaan" wordt genegeerd, vanaf de telefoon en vanaf de tv.
- [ ] **B2** Wie uitdeelt tikt een naam aan, zoals nu. De host kan dat ook voor hem doen, bij "Hardop gezegd? Tik jij de naam aan." De eerste tik telt. — *klaar als:* een andere speler het niet kan en twee tikken tegelijk maar één keer tellen.
- [ ] **B3** De tv heeft dezelfde namen als noodknop, zodat het spel nooit vastloopt als telefoons wegvallen.
- [ ] **B4** Staan er meer uitdeelbeurten tegelijk open, dan is per beurt duidelijk wie uitdeelt en hoeveel. Doorgaan kan pas als ze allemaal klaar zijn.
- [ ] **B5** Je kunt niet aan jezelf uitdelen (zoals nu).
- [ ] **B6** Met precies 2 spelers of teams gaan de slokken meteen vanzelf naar de ander. — *klaar als:* er geen keuze verschijnt en de slokken direct meetellen.
- [ ] **B7** Er vallen nooit meer slokken weg uit de telling, ook niet bij de tussenstand of de beurt waarmee iemand wint.

### C. De telling
- [ ] **C1** Elke slok die op het scherm staat telt precies één keer mee voor wie hem moet nemen. Bij teams geldt het getal per teamlid: staat er 2, dan neemt ieder teamlid er 2 en gaat de teller met 2 omhoog.
- [ ] **C2** Draait de host een uitslag om (plaatsing, of titel + artiest), dan veranderen de slokken mee: de oude straffen gaan van de teller af en de nieuwe komen erbij en in beeld. — *klaar als:* de teller gelijk is aan een spel waarin de uitslag meteen zo was. Twee keer omdraaien geeft weer hetzelfde als eerst.
- [ ] **C3** De straf voor de laatste plek of gelijke stand klopt ook als er tijdens de tussenstand wordt omgedraaid.
- [ ] **C4** De eindlijst op tv en telefoon zegt bij teams "zoveel nam ieder teamlid". Zonder teams staat die regel er niet. De prijs voor dorstigste speler of team gebruikt hetzelfde getal.
- [ ] **C5** De aantallen per niveau en wanneer een straf valt blijven zoals nu (`docs/r02-1-eisen.md`, tabel A2).

### D. Uitleg
- [ ] **D1** De zin "Water of overslaan mag altijd" is overal weg, op tv en telefoon.
- [ ] **D2** Het uitleg-scherm op de telefoon toont de straffen als lijst zoals in het ontwerp, met per straf wanneer hij geldt. In elk geval duidelijk: "Niemand goed" komt boven op "Mis"; "Perfect" is plek én titel + artiest goed; "Laatste" en "Gelijke stand" gelden na elke ronde.
- [ ] **D3** De uitleg klopt bij elk niveau: aantallen van Medium, Veel en Extreem, en de regels van Original, Pro en Expert. In Pro en Expert kost een foute titel de kaart en geldt dus "Mis".
- [ ] **D4** De uitleg op de tv noemt dezelfde voorwaarden, kort, en alles past.

### E. Controle met echte browsers
- [ ] **E1** Een schermtest start een tv en een aparte telefoon per speler, elk in een eigen tabblad of browser, en speelt hele potjes tot de winnaar.
- [ ] **E2** De test houdt zelf een lijst bij van wat er op de schermen staat en rekent niet met de teller van het spel. Aan het einde vergelijkt hij die met de eindlijst op de tv en op elke telefoon. — *klaar als:* alles precies gelijk is.
- [ ] **E3** Minstens deze potjes: 2 teams op Medium, 3 teams op Veel, 4 losse spelers op Extreem, en 1 potje in Pro. Samen komt elke straf uit de tabel minstens één keer voor, net als uitdelen door de speler, door de host en vanaf de tv, en een omgedraaide uitslag.
- [ ] **E4** De test vergelijkt de aantallen in de uitleg op het scherm met de straffen die echt vallen.
- [ ] **E5** Daarnaast speelt een snelle test zonder browser minstens 200 potjes met willekeurige keuzes (2, 4 en 10 spelers, alle niveaus) en vindt geen enkel verschil.
- [ ] **E6** Het rapport heeft per potje een tabel: verwacht, eindlijst, verschil.

## Bijzondere situaties
- Wie moet uitdelen valt weg → de host of de tv tikt de naam aan.
- Wie moet uitdelen wordt uit het spel gehaald → die uitdeelbeurt vervalt en het spel kan verder. Blijven er 2 over terwijl er nog iets openstaat, dan geldt B6.
- Tv herladen of pauze tijdens het uitdelen → hetzelfde blijft openstaan, niets telt dubbel.
- Een bewaard spel van vóór deze ronde → werkt door zonder foutmelding.
- Na omdraaien staan er geen slokken meer → de gewone 10 seconden. Staan er juist wel slokken → wachten op de host.
- De host start het spel terwijl iemand zijn naam aanpast → het spel start, de niet opgeslagen wijziging vervalt.
- Twee spelers kiezen tegelijk dezelfde kleur of naam → de eerste krijgt hem, de ander ziet de melding en houdt wat hij had.
- 10 spelers of teams met lange namen → alles past op tv en telefoon, en Doorgaan blijft zichtbaar.

## Stijl
- `docs/ontwerp/r04-ontwerp.html` is de maatstaf voor het uiterlijk. Namen, aantallen en de knoppenbalk bovenaan zijn voorbeeld. Het tabblad Tv toont alleen de inhoud van de onderbalk; de maten volgen de bestaande tv-stijl.
- Verder blijft de bestaande stijl zoals hij is. Er is geen `DESIGN.md` en die hoeft er nu niet te komen.

## Niet doen (buiten deze ronde)
- Geen andere aantallen of straffen, geen naam wijzigen tijdens het spel, geen telling over meerdere potjes of het totaal van een heel team.
- Geen functies toevoegen die hier niet staan. Ideeën komen als suggestie in het rapport.

## Randvoorwaarden
- **Data:** geen Supabase-tabellen, alleen het bestaande realtime-kanaal.
- **Techniek:** aan Neon overgelaten, binnen de bestaande stack.

## Wat Josse (misschien) zelf moet doen
- Na het live zetten één potje met echte telefoons en Spotify.
