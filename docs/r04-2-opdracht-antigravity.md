# Opdracht voor Antigravity: ronde 04, slokken kloppen altijd en naam aanpassen

Jij maakt het plan, bepaalt de techniek en bouwt het. Ik heb beschreven wát ik wil. Hoe het eruitziet ligt vast in het goedgekeurde ontwerp: ontwerp zelf geen schermen. Leg je keuzes kort uit in gewoon Nederlands; ik ben geen ervaren programmeur.

## Lees eerst
1. `docs/r04-1-eisen.md`: **dit is de maatstaf.** Bij twijfel gaat dit voor.
2. `docs/ontwerp/r04-ontwerp.html`: open het in de browser en klik alles door.
3. `docs/r02-1-eisen.md` (tabel A2) en `docs/r03-1-eisen.md`: dit moet blijven werken.
4. `README.md` en de code: `src/game/engine.ts`, `rules.ts`, `public.ts`, `types.ts`, `src/net/messages.ts`, `src/phone/PhoneApp.tsx`, `src/tv/TvApp.tsx`, `src/tv/useTvGame.ts`.

Deze app heeft geen `AGENTS.md` en geen `DESIGN.md`. Maak ze niet; de vaste regels staan hieronder.

## Uitgangspunten
- Werk op **branch `r04-slokken-en-naam`** vanaf de laatste `main`. Staan de documenten van deze ronde nog niet in git, commit die dan als eerste. Niet mergen, geen force-push, geen productie-deploy.
- Bouw voort op de bestaande code en stijl. Alleen de tv past spelregels toe; telefoons krijgen geen spoilers of geheimen.
- Geen Supabase-tabellen of -instellingen. Geen geheimen in de repo.
- **Ik ben er niet bij.** Stel geen vragen. Kies bij twijfel het veiligste en zet het onder "Keuzes en aannames". Stop alleen als twee eisen elkaar tegenspreken. Probeer een probleem maximaal drie keer en ga dan verder.
- Bepaal zelf de volgorde en bouw alles achter elkaar. Commit en push na elke afgeronde stap.
- Zoek in grote bestanden en lees alleen wat je nodig hebt.

## Wat je bouwt
Alle eisen uit `docs/r04-1-eisen.md`. Verwijs in plan en rapport naar de eisnummers.

Gevonden in de huidige code (30 december 2026), controleer het zelf:
- De teller klopte in een simulatie van ruim 200 potjes met wat er op het scherm staat. Het verschil ontstaat doordat `proceed` doorgaat terwijl er nog een `give` zonder `targetId` openstaat. Die verdwijnt daarna in `beginPlacing` of `win`.
- `giveSips` accepteert nu alleen de uitdeler zelf.
- `flipVerdict` en `flipClaim` passen de slokken en `stats.sips` niet aan. Omdraaien mag ook in de tussenstand, als de straffen van de onthulling al uit `drinks` zijn.
- `handleJoin` werkt een bestaande speler in de lobby al bij, maar negeert een bezette kleur zonder melding, controleert geen dubbele naam en kan teamleden niet leegmaken.
- De watertekst staat in `WATER_NOTE` (`rules.ts`) en wordt gebruikt op tv en telefoon.

Werk in het plan deze voorbeelden uit, met de teller na elke stap:
1. 3 teams, Medium: mis en gestolen, terwijl een andere steler fout zat; de host tikt de naam aan.
2. 2 teams, Veel: perfecte beurt; de slokken gaan vanzelf naar de ander.
3. Mis op Extreem, de host draait om naar goed en weer terug.
4. Omdraaien in de tussenstand, waardoor een ander team laatste staat.
5. Titel + artiest omgedraaid van fout naar goed bij een goede kaart; daarna moet er nog uitgedeeld worden.

## Niet doen
- Niets bouwen wat niet in de eisen staat. Een goed idee zet je onder "Suggesties".
- Geen tests aanpassen om ze groen te krijgen. Alleen tests waarvan de eis zelf veranderd is mag je bijwerken: de watertekst, doorgaan met open uitdeelbeurten, uitdelen met 2 spelers en de tekst van de uitleg. Noem elke aangepaste test met reden in het rapport.

## Testen
- `npm run build`, `npm test` en `npm run e2e` groen.
- Schermtest voor onderdeel E in `e2e/r04.spec.ts`, met de nep-speler (`/tv?nep=1&net=lokaal`, versnellen kan met `&snel=1`). Telefoons delen dan één browser, elk in een eigen tabblad. Speel via de knoppen op het scherm; laat de verwachte slokken nooit uit `stats.sips` of `__tt()` komen. `__tt()` mag je alleen gebruiken om te weten welke plek goed of fout is.
- Tests die halverwege beginnen: tv herladen met een open uitdeelbeurt, uitdeler uit het spel gehaald, omdraaien na het uitdelen.
- Browsercontrole alleen voor de gewijzigde schermen: lobby met aanpassen, uitdelen (host, uitdeler, ander, tv), eindlijst en uitleg. Op 390×844 en tv 1920×1080, ook met 10 teams en lange namen. 320 breed alleen op horizontale scroll. Doel: 0 console-errors. Hooguit één screenshot per scherm in `docs/screenshots/r04/`; oude screenshots niet overschrijven.

## Afronden
1. Schrijf **eerst** je plan in `docs/r04-3-plan.md`. Push het plan, **stop** en geef de korte prompt voor Claude Code om het te controleren. Bouw pas als het kopje "Plancontrole" in het plan is ingevuld.
2. Houd `docs/r04-4-rapport.md` bij: per eis gedaan, deels of niet, met het bestand, en de tabel uit E6.
3. Werk `README.md` bij.
4. Eindig in de chat met de korte prompt voor Claude Code (uit de skill app-bouwen).
