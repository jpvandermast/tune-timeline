# Tune Timeline

Online muziektijdlijn-feestspel voor 2–10 spelers. De pc aan de tv is het bord en speelt de muziek via Spotify; iedereen speelt op de eigen telefoon, zonder app of account.

- Live: https://tune-timeline.vercel.app (tv: `/tv`, meedoen: `/speel`)
- Ontwerp en voorbereiding: [`docs/`](docs/) — bron van waarheid is `docs/concept-v2/CONCEPT.md`, het uiterlijk staat in `docs/concept-v2/mockups/index.html`.

## Stand: fase 3 + ronde 01 t/m ronde 04 (slokken kloppen altijd, naam aanpassen in de lobby)

Werkt:
- **Fase 1, kernspel:** lobby met QR-code en code, startkaarten (uniek jaar 1960–2015; de oudste begint, of de tv loot, zie ronde 02), beurtstart, nummer speelt, live plaatsen, vastzetten, onthulling, tussenstand, winnaar, "Nog een potje". Telefoons herverbinden; de tv bewaart het spel ("Muziek hervatten"). Nummer speelt niet → ander nummer.
- **Fase 2, tokens:** stelen (10 s, "Pas", eerste tik wint, alle uitkomsten), overslaan, kopen, titel + artiest (de host beoordeelt, zie ronde 01), max 5 tokens, hostmenu.
- **Uitleg-scherm** na "Start": tv met 4 blokken en "Shazam = je bent af", telefoon met lijst en "Begrepen" (tv toont "klaar: 3 van 4"). De host tikt "Begrepen" (of klikt op de tv).
- **Meegokken + "Beste oor":** wie niet aan de beurt is, tikt stiekem een gat ("jouw gok", gele stippelrand) tot het vastzetten. Tv: "meegokkers: N" en bij de onthulling "Meegokkers goed: 1 van 2"; telefoon: "Jij zat goed 👂". Telt niet voor de winst.
- **Emoji-reacties** 🔥😂😱🎶 in de lobby, bij andermans beurt en in de tussenstand; max 1 per 3 s; zweven 2 s bij het bordje. De host kan ze uitzetten.
- **Animaties en geluid** (Web Audio): kaart vliegt in een boog naar het bordje van de steler, munt rolt naar/van een bordje met "+1"/"−1", "+1" stijgt op bij een goede kaart, steelfiche valt in het gat, stempel "VASTGEZET", trommelroffel 1,2 s vóór de flip, tik per seconde in de laatste 3 s, muziek 1 s fade-in en 2 s fade-out, match point met lage puls en trommelroffeltje. Er knippert maar één ding tegelijk.
- **Eindoverzicht** 8 s na de winnaar: ranglijst, 4 prijzen (Beste oor, Meesterdief, Tijdreiziger, Bijna!) en de overgeslagen nummers.
- **Lobby:** niveau, doel, plaatstijd en speelduurschatting (schaalt met spelers, doel, plaatstijd en niveau); advies "doel 8" bij 8+ spelers.
- **Randgevallen:** actieve speler offline → "Wachten op Sanne… 20", daarna overgeslagen (host kan meteen overslaan). Late instappers tot het einde van ronde 2 (1 startkaart, start-tokens, achteraan in het rondje), daarna toeschouwer (meegokken en reacties). "Ik speelde al" (lege accu): naam tikken, host bevestigt "Is dit Sanne?" op de telefoon of op de tv.
- **Tweede tv:** een tweede tv-pagina voor dezelfde kamer toont "Er is al een tv actief voor deze kamer." (met "Toch deze tv gebruiken").
- **Spotify-betrouwbaarheid:** speler na 15 s niet klaar → "Gebruik de Spotify-app op deze pc" (apparaat kiezen via Spotify Connect). Tijdens het spel: "Spotify is even weg… poging 1–3 van 3", spel pauzeert vanzelf en gaat verder als het terug is; daarna "Opnieuw verbinden" of de Spotify-app. Verlopen inlog → spel pauzeert met "Opnieuw inloggen"; alles blijft bewaard.
- **Pro en Expert** (kies in de lobby): start-tokens 5 / 3, titel + artiest verplicht, het oordeel van de host beslist over de kaart (bij een goede steler twee rijen, één keer bevestigen), stelen op de plek van de actieve speler mag, gelukte steal kost geen token. Expert: jaarwiel op de telefoon, exact jaar nodig (ook voor stelers).
- **Toegankelijkheid:** "minder beweging" (systeeminstelling) maakt van vliegen/schuiven korte fades; letter-avatar en ✓/✕ naast elke kleur.
- **Space Grotesk** (open licentie, `public/fonts/`, zelf gehost) voor koppen, jaartallen en cijfers.

### Ronde 01: de host bepaalt het tempo en het oordeel (`docs/r01-1-eisen.md`)

- **Titel + artiest beoordeelt alleen de host** (de eerste speler in de lobby, die ook "Begrepen" en het hostmenu bedient). Het stemmen met "Fout!"/"Klopt" door alle spelers is weg. Na de onthulling ziet de host op de telefoon de echte titel en artiest, kiest **Goed** of **Fout** (wisselen mag) en tikt **Bevestigen**; pas dan telt het. Er loopt geen timer: het scherm wacht. Original: goed = +1 token (max 5), fout = geen token (+ 1 slok "Titel/artiest fout!" bij drankspel). Pro/Expert: het oordeel beslist over de kaart; bij een goede steler beoordeelt de host twee rijen en bevestigt één keer. De host beoordeelt ook zijn eigen beurt. Andere telefoons zien "Wachten tot Josse titel + artiest beoordeelt…".
- **Doorgaan bij slokken:** staat drankspel aan en staan er slokken op het scherm (drinken, uitdelen, iedereen) na een beurt of in de tussenstand ("Laatste plek", "Gelijke stand"), dan gaat het spel pas verder als de host **Doorgaan** tikt. De host ziet een overzicht van alle slokken; de anderen zien "Wachten tot Josse doorgaat…". Uitdelen kan tijdens het wachten nog; Doorgaan mag ook als nog niet alles is uitgedeeld (niet-uitgedeelde slokken vervallen zoals voorheen). Geen slokken of drankspel uit: alles gaat vanzelf door (na de onthulling of het oordeel 10 s, zie ronde 03; tussenstand 6 s).
- **Tv als noodknop:** de tv toont "Wachten op Josse" onderin (in plaats van de tijdbalk) met dezelfde knoppen: Goed/Fout, "Bevestigen (tv)" en "Doorgaan (tv)". Die werken alleen op de tv-pagina zelf; een telefoon kan ze niet sturen. Een gewone speler die "judge", "confirmJudge" of "proceed" stuurt, wordt door de spelmotor genegeerd ("Dat beslist Josse (de host).").
- Het wachten overleeft pauze, tv herladen ("Muziek hervatten"), herverbinden, "Ik speelde al", late instappers en wegvallende spelers. Een host wisselen bestaat niet in de app; met "Ik speelde al" krijgt de nieuwe telefoon van de host de knoppen.

### Ronde 02: drankniveaus, slokkenoverzicht en willekeurige beginner (`docs/r02-1-eisen.md`)

- **Drankspel: Uit, Medium, Veel of Extreem** (host, in de lobby). Alle aantallen staan in één tabel: `SIPS` in `src/game/rules.ts`. De uitleg in de lobby en op het uitleg-scherm leest dezelfde tabel. Bij Extreem staat er "Water of overslaan mag altijd". Een bewaard spel van vóór deze ronde met drankspel aan telt als Medium (bewust lichter dan eerst).
- **Slokkenlijst aan het einde**, meeste slokken bovenaan, met "+ bak" bij wie de bak trekt: op de tv in het eindoverzicht en op elke telefoon (eigen speler of team gemarkeerd). Bij teams geldt het aantal per teamlid.
- **Wie begint:** oudste kaart (standaard) of willekeurig. Bij willekeurig loot de tv na het delen 2,5 seconde langs de namen. De uitkomst ligt al vast in het bewaarde spel (seed), dus herladen of pauze verandert niets. "Nog een potje" loot opnieuw.

### Ronde 03: pauze met groot kaartje na de onthulling (`docs/r03-1-eisen.md`)

- Na het omdraaien (en vliegen of wegvallen) van de kaart, ruim 3 s, staat het kaartje groot op de tv en op elke telefoon: jaartal, titel en artiest, nooit afgekapt. Daarnaast goed/fout, stelen en slokken.
- **Geen slokken:** 10 s aftelling op de tv (`TIMES.cardPause`), daarna vanzelf verder. De host kan eerder tikken op **Doorgaan** (of "Doorgaan (tv)").
- **Wel slokken:** geen timer, het kaartje blijft tot de host doorgaat. Het is altijd óf wachten óf 10 s (`startCardPause` in `src/game/engine.ts`).
- **Titel + artiest:** eerst het oordeel van de host, daarna dezelfde pauze. Tussenstand en winnaar komen pas na de pauze.
- Hostpauze: de resterende tijd loopt daarna verder. Tv herladen: het kaartje blijft en de 10 s beginnen opnieuw.

### Ronde 04: slokken kloppen altijd en naam aanpassen in de lobby (`docs/r04-1-eisen.md`)

- **Naam, teamleden en kleur aanpassen in de lobby:** bij je eigen regel staat de knop **Aanpassen**. Zonder teams wijzig je naam en kleur; met teams ook de teamleden (inclusief volledig leegmaken). Lege of al gekozen namen worden geweigerd (hoofdletter-ongevoelig), bezette kleuren zijn doorgestreept. Aanpassen kan alleen in de lobby (ook na "Terug naar lobby"); instappen blijft werken zoals voorheen.
- **Eerst uitdelen, dan pas doorgaan:** zolang er nog slokken uitgedeeld moeten worden, blijft **Doorgaan** grijs ("Eerst nog uitdelen") op telefoon en tv; ook zelf verstuurde `proceed`/`tvProceed`-acties worden genegeerd. Naast de uitdeler zelf kan ook de host aantikken ("Hardop gezegd? Tik jij de naam aan.") en heeft de tv dezelfde namen als noodknop (`tvGiveSips`). De eerste tik telt. Met precies 2 spelers of teams gaan uitdeel-slokken direct vanzelf naar de ander.
- **Omdraaien past slokken en telling aan:** bij `flipVerdict` en `flipClaim` (ook in de tussenstand) worden oude straffen exact van de teller gehaald en nieuwe opgeteld; twee keer omdraaien geeft exact dezelfde teller. Late instappers worden niet geraakt door straffen van vóór hun komst. Leidt omdraaien in de tussenstand tot de winnende kaart, dan vervalt de tussenstandstraf en gaat het spel naar de winnaar.
- **Duidelijkere uitleg en eindlijst:** "Water of overslaan mag altijd" is overal verwijderd. Het uitleg-scherm op telefoon en tv toont alle straffen met voorwaarde en aantal voor het gekozen spel- en drankniveau. Bij teams zegt de eindlijst "zoveel nam ieder teamlid".
- **Verificatie:** 210 willekeurige potjes in `src/game/__tests__/r04.test.ts` en 4 volledige browserpotjes in `e2e/r04.spec.ts` (met onafhankelijke telling vanaf het scherm) draaien met 0 slokverschillen. Ontwerp: `docs/ontwerp/r04-ontwerp.html`.

Keuzes die ik zelf maakte (staan niet letterlijk in CONCEPT): late instappers krijgen de start-tokens van het gekozen niveau; in Expert mag een steler ook op de plek van de actieve speler (net als in Pro) en moet een steler ook een jaar kiezen; als een kandidaat-steler in Pro/Expert wordt afgekeurd, gaat de kaart weg (geen tweede stemronde).

Niet zelf te testen (alleen met nep-speler en browsertabbladen): echte Spotify-weergave (SDK, fade-in/-out, de terugvaloptie met de echte Spotify-app, een echt verlopen token), echte telefoons (iPhone/Android, trillen, wake lock, vergrendelen) en wifi/4G-wissels. Zie het testplan in `docs/04-prompt-claude-code.md` hoofdstuk 8.

## Lokaal starten

1. `.env.local` staat in deze map (zie `.env.example` voor de namen; nooit committen).
2. `npm install`
3. `npm run dev` → http://127.0.0.1:5173 (Spotify staat `localhost` niet toe, `127.0.0.1` wel).
   - Tv: http://127.0.0.1:5173/tv
   - Zonder Spotify en zonder internet: http://127.0.0.1:5173/tv?nep=1&net=lokaal, en open de QR-link (rechtsonder, ook in de adresbalk-variant `/speel/CODE?net=lokaal#…`) in andere tabbladen van dezelfde browser als "telefoons".

## Nummerlijst maken (eenmalig)

```bash
npm run songs
```

Opent je browser om in te loggen bij Spotify (alleen je playlists lezen), haalt de playlist uit `SPOTIFY_PLAYLIST_ID` op, zoekt bij MusicBrainz het oorspronkelijke jaar (1 verzoek per seconde) en schrijft `public/songs.json` en `data/rapport.md`. Jaartallen die je zelf controleert zet je in `data/corrections.csv` (`spotifyId;jaar;notitie;startMs`); die winnen altijd. Daarna opnieuw `npm run songs` (snel, alles staat in de cache) en committen.

## Testen

```bash
npm run build                # typecheck + productiebouw
npm test                     # spelregels, Spotify-token en jaarbepaling (Vitest)
npm run e2e                  # schermtests met Playwright: game, tokens, layout (10 spelers), phase3, r01, r02, r03 en r04 (nep-speler)
RUN_SUPABASE=1 npm run e2e   # ook een test via het echte Supabase Realtime-kanaal
PW_BASE=https://tune-timeline.vercel.app RUN_SUPABASE=1 npx playwright test e2e/supabase.spec.ts  # tegen de live site
```

Screenshots van de schermtests komen in `test-results/screens/` (Playwright maakt die map bij elke run leeg); die van ronde 01 t/m 04 in `docs/screenshots/r01/` t/m `r04/`.

Testhulp met de nep-speler (`/tv?nep=1&net=lokaal`): in de console van de tv `__tt()` (status), `__ttSet(status)`, `__ttDispatch(event)` (bv. `{type:'tvProceed', now: Date.now()}`), `__ttSpotify('weg', 3)` (Spotify valt weg, 3 mislukte pogingen) en `__ttSpotify('auth')` (inlog verlopen). Ronde 01 lokaal proberen: zet in de lobby Drankspel aan, laat iemand "Ik noem titel + artiest" aanzetten en kijk op het tabblad van de host (de eerste speler).

## Techniek in het kort

Vite + React + TypeScript, statisch op Vercel. Spelregels als pure functie in `src/game/` (`apply(state, event) → { state, effects }`); alleen de tv past regels toe en stuurt de telefoons een publieke status zonder spoilers. Realtime via Supabase Broadcast + Presence (geen tabellen). Spotify via Authorization Code + PKCE en de Web Playback SDK. `songs.json` wordt alleen door `/tv` opgehaald.
