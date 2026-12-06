# Opdracht voor Claude Code: ronde 01, admin bepaalt tempo en oordeel

Je bent mijn ontwikkelaar én controleur voor deze kleine ronde. Ik ben geen ervaren programmeur: leg keuzes kort uit in gewoon Nederlands. Ik ben er niet continu bij: stel geen vragen tenzij iets echt niet kan, kies de meest redelijke aanpak en zet die in je eindsamenvatting.

## Lees eerst
1. `README.md` (stand en testhulp) en `AGENTS.md` / `CLAUDE.md` als die er zijn.
2. `docs/r01-1-eisen.md`: **dit is de maatstaf.** Bij twijfel gaat dit voor.
3. De regels in `docs/concept-v2/CONCEPT.md` over bezwaar (2.7), niveaus (2.8) en randgevallen (2.9).
4. De code: `src/game/engine.ts` (fases, `afterReveal`, `objectionVote`, `closeObjection`, `settlePro`, `endTurn`, `applyRevealDrinks`, `applyStandingsDrinks`, `tick`/deadline-afhandeling, `resume`), `src/game/types.ts`, `src/game/rules.ts` (`TIMES`), `src/game/public.ts`, `src/net/messages.ts`, `src/phone/PhoneApp.tsx`, `src/tv/TvApp.tsx`, `src/phone/usePhone.ts`, `src/tv/useTvGame.ts`, en de bestaande tests in `src/game/__tests__/` en `e2e/`.

## Wat er nu is en wat moet veranderen
Nu gaat het spel na het resultaat en de tussenstand vanzelf door via timers (`TIMES.objectionResult`, `TIMES.standings`, ruim 4,5 s bij open uitdeel-slokken). Bij "ik noem titel + artiest" stemmen alle andere spelers in fase `objection` met "Fout!" of "Klopt" (6 s, helft nodig).

Josse wil dit zo, in het kort (de volledige afvinkbare eisen staan in `docs/r01-1-eisen.md`):
1. **Doorgaan pas als de admin klikt, als er slokken zijn.** Zijn er slokken en staat drankspel aan (na een beurt of in de tussenstand), dan wacht het spel zonder timer op "Doorgaan" van de admin. "Alle slokken gedaan" beslist de admin zelf: geen "Gedaan"-knoppen voor spelers. Zonder slokken blijft het automatisch zoals nu.
2. **Alleen de admin (host) beoordeelt titel + artiest.** Het stemmen door spelers verdwijnt. De admin ziet de echte titel en artiest, kiest Goed of Fout, en moet daarna Bevestigen. Het scherm gaat niet automatisch door tot dat gebeurd is. Dat geldt voor Original (token), Pro en Expert (kaart; twee rijen bij een goede steler, één bevestiging).
3. **Noodknop:** dezelfde acties kunnen ook vanaf de tv-pagina (net als "Begrepen" nu). Admin mag ook zijn eigen beurt beoordelen.

## Aanpak (jij beslist de details, houd je aan deze richting)
- Maak in de engine nieuwe intents voor: oordeel kiezen (Goed/Fout, per rij), oordeel bevestigen, en doorgaan. Verwijder of vervang het oude `objection`-stemmen. Controleer in de engine dat alleen de host of de tv deze intents mag sturen (negeer ze stil of met een korte melding van een gewone speler).
- Laat de fase `objection` zonder deadline wachten (`deadline = null`) tot bevestigd; na bevestigen het bestaande resultaat tonen. Maak een wachtstand "wacht op doorgaan" (nieuwe fase of vlag, jouw keuze) voor de momenten met slokken, in beurt-einde én tussenstand. Zorg dat `resume` (pauze), herverbinden, `reclaim` ("Ik speelde al"), late instappers, wegvallende spelers en `maybeCloseObjection`/`rowDone` er niet op vastlopen.
- Let op `giveSips` (uitdelen): spelers mogen tijdens het wachten nog uitdelen; "Doorgaan" mag ook zonder dat alles uitgedeeld is, en niet-uitgedeelde slokken vervallen zoals ze nu bij het volgende scherm vervallen (blijf bij het bestaande gedrag).
- Pas `public.ts` aan zodat de telefoon van de admin de echte titel/artiest en zijn knoppen krijgt, en andere telefoons alleen "Wachten tot <naam> ..." zien. Titel en artiest mogen niet naar niet-admin-telefoons lekken vóór de onthulling.
- Telefoon admin: duidelijke grote knoppen Goed, Fout, Bevestigen, Doorgaan. Overzicht wie wat drinkt of uitdeelt. Tv: toont dat er op de admin gewacht wordt, met dezelfde knoppen als noodknop. Gebruik de bestaande stijl en geluiden.
- Teksten Nederlands. Houd het klein: niets bouwen wat niet in de eisen staat; ideeën zet je als suggestie in het rapport.
- Geen tests aanpassen om ze groen te krijgen: tests van het oude stemmen vervang je door tests voor het nieuwe gedrag. Voeg tests toe voor elke eis in A, B en C (engine-tests in Vitest, schermtests in Playwright met de nep-speler).

## Testen (alles zelf doen)
1. `npm run build`, `npm test`, `npm run e2e` allemaal groen. Optioneel `RUN_SUPABASE=1 npm run e2e` als dat lokaal werkt.
2. Loop in de browser (nep-speler: `/tv?nep=1&net=lokaal`, telefoons in andere tabbladen) minstens deze scenario's door en controleer ze met screenshots in `docs/screenshots/r01/`:
   - Original: claim aan, admin Goed + Bevestigen (token erbij); claim aan, admin Fout + Bevestigen (geen token, slok); omwisselen Goed→Fout voor bevestigen.
   - Pro of Expert met een goede steler (twee rijen, één bevestiging).
   - Drankspel aan met slokken: scherm blijft staan tot Doorgaan, ook na lange tijd; zonder slokken gaat het vanzelf door.
   - Tussenstand met "laatste plek"/"gelijke stand": wacht op Doorgaan.
   - Admin speelt zelf een beurt en beoordeelt die zelf.
   - Niet-admin kan de nieuwe intents niet sturen; tv-noodknop werkt.
   - Pauze en herverbinden tijdens het wachten.
3. 0 console-errors, geen horizontale scroll op 390×844.

## Live zetten (Josse wil dit meteen online)
1. Alleen als stap "Testen" volledig groen is: werk `README.md` bij (nieuwe spelregels en testhulp) en schrijf `docs/r01-5-review.md` (per eis A1–D3: gehaald ja/nee, hoe gecontroleerd, wat niet te testen was, vooral echte telefoons en echte Spotify).
2. Controleer dat `.env.local` en `.env.backup.local` NIET in git komen (`git status`, `.gitignore`), en dat er geen geheimen in de wijziging staan.
3. Commit met een duidelijke Nederlandse boodschap en push naar `main`. Vercel deployt automatisch via GitHub.
4. Controleer dat de Vercel-deployment van die commit op READY staat (Vercel-koppeling, CLI of `gh`), en open https://tune-timeline.vercel.app/tv en `/speel` om te zien dat de nieuwe versie draait (bijvoorbeeld de nieuwe knoppen of een versienummer). Als de deployment faalt: lees de logs, repareer en push opnieuw (max 2 pogingen), daarna stop en meld wat er mis is.
5. Raak Supabase niet aan en doe niets met de echte Spotify-inlog.

## Eindigen
Geef een korte samenvatting in het Nederlands: wat is nu anders, welke keuzes je zelf maakte, wat niet te testen was (echte telefoons/Spotify, dat moet ik zelf een keer proberen) en de link naar de live versie.
