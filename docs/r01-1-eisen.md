# Eisen ronde 01: admin bepaalt het tempo en beoordeelt titel + artiest

*App: tune-timeline · Datum: 2026-12-06 · Opgesteld met Josse in Claude chat*

## Afspraken voor deze ronde
- **Soort:** aanpassing van een bestaande app (live in gebruik)
- **Uitvoering:** in één keer, door Claude Code zelf (geen Antigravity)
- **Live zetten:** direct mergen naar `main` en pushen; Vercel deployt automatisch
- **Branch:** werk mag direct op `main` (kleine ronde), maar alleen pushen als build en tests groen zijn

## Doel
Het spel gaat nu te snel door: slokken kunnen nog niet gedaan zijn terwijl het volgende scherm er al is, en bij "ik weet titel + artiest" kunnen alle spelers bezwaar maken. Straks bepaalt alleen de admin (de host) het tempo en het oordeel over titel + artiest.

"Admin" = de host (`hostId`), die ook al "Begrepen" op het uitleg-scherm en het hostmenu bedient.

## Eisen (checklist)

### A. Doorgaan pas als de admin klikt (als er slokken zijn)
- [ ] **A1** Zodra er in een beurt of tussenstand slokken zijn (drinken, uitdelen, "iedereen", bak trekken) en drankspel staat aan, gaat het scherm NIET meer vanzelf door. — *klaar als:* na onthulling/oordeel blijft het scherm met de slokken staan tot de admin op "Doorgaan" tikt, ook na 60 s.
- [ ] **A2** Dit geldt voor beide momenten: einde van een beurt (reveal/objection-resultaat) én de tussenstand (laatste plek, gelijke stand). — *klaar als:* beide wachten op de admin.
- [ ] **A3** Zijn er geen slokken (of staat drankspel uit), dan blijft alles zoals nu: automatisch door met de bestaande timers.
- [ ] **A4** "Alle slokken gedaan" beslist de admin zelf: er komen GEEN extra "Gedaan"-knoppen voor spelers, en uitdelen hoeft niet eerst gekozen te zijn voordat de admin kan doorgaan.
- [ ] **A5** De admin ziet op de telefoon een duidelijke "Doorgaan"-knop plus wie wat moet drinken. Andere spelers zien "Wachten tot <naam admin> doorgaat" (of vergelijkbaar, in het Nederlands).
- [ ] **A6** De tv toont dat er op de admin gewacht wordt (geen aftelbalk die ophoudt te kloppen, geen verwarrende timer).

### B. Alleen de admin beoordeelt titel + artiest
- [ ] **B1** Het bezwaar-stemmen door alle spelers verdwijnt volledig: geen "Fout!"/"Klopt"-knoppen meer op de telefoons van andere spelers.
- [ ] **B2** Als een speler "ik noem titel + artiest" heeft aangezet, ziet de admin na de onthulling op zijn telefoon de echte titel en artiest en kiest **Goed** of **Fout**. Daarna moet de admin **Bevestigen**. — *klaar als:* pas na Bevestigen telt het oordeel.
- [ ] **B3** Het scherm gaat hier niet automatisch door: geen timer die het oordeel afkapt; het wacht tot de admin Goed/Fout gekozen en bevestigd heeft.
- [ ] **B4** Het oordeel werkt voor alle niveaus zoals de regels nu zijn: Original (goed = +1 token, max 5, fout = geen token en eventueel slok "Titel/artiest fout!"), Pro en Expert (oordeel beslist over de kaart; bij een goede steler twee rijen: de admin beoordeelt beide en bevestigt één keer).
- [ ] **B5** De admin mag ook zijn eigen beurt beoordelen. Dezelfde knoppen, geen speciale uitzondering.
- [ ] **B6** De admin kan voor bevestigen nog van Goed naar Fout wisselen (en andersom).
- [ ] **B7** Na Bevestigen volgt het resultaat (en eventuele slokken); daarna geldt A (wachten op Doorgaan als er slokken zijn, anders de korte bestaande resultaat-timer).

### C. Noodknop en randgevallen
- [ ] **C1** De tv heeft dezelfde knoppen als noodknop (Goed/Fout, Bevestigen, Doorgaan), net zoals "Begrepen" nu ook op de tv kan. Dit werkt alleen vanaf de tv-pagina, nooit van een gewone spelerstelefoon.
- [ ] **C2** Alleen de host of de tv mag deze acties sturen; een speler die ze handmatig verstuurt wordt genegeerd (controle in de engine, niet alleen in de interface).
- [ ] **C3** Pauze, herverbinden, "Ik speelde al", late instappers en een speler die tijdens het wachten wegvalt: het wachten blijft intact en het spel loopt niet vast. Valt de admin weg, dan blijft de tv-noodknop werken.
- [ ] **C4** Wordt de host gewijzigd of overgedragen (als die functie bestaat), dan krijgt de nieuwe host de knoppen.
- [ ] **C5** "Plaatsing omdraaien" door de host (bestaand) en de bestaande hostmenu-acties blijven werken.

### D. Niet kapot maken
- [ ] **D1** Alle bestaande spelregels, tokens, stelen, kopen, meegokken, teams en drankspel blijven werken zoals nu.
- [ ] **D2** `npm run build`, `npm test` en `npm run e2e` zijn groen. Tests die het oude bezwaar-stemmen testen worden vervangen door tests voor het nieuwe admin-oordeel (niet verwijderd om groen te worden). Nieuwe tests voor A en B.
- [ ] **D3** Alle nieuwe tekst in het Nederlands, passend in de bestaande stijl. Telefoon en tv blijven leesbaar op 390×844 en op de tv, ook met 10 spelers.

## Niet doen (buiten deze ronde)
- Geen "Gedaan"-knoppen voor spelers, geen extra instellingen, geen nieuwe spelregels.
- Supabase niet aanraken (het spel loopt via het realtime-kanaal); geen geheimen in de repo.
- Geen functies toevoegen die hier niet staan.
