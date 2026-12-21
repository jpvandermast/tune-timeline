# Opdracht voor Claude Code: ronde 02, drankniveaus, slokkenoverzicht en willekeurige beginner

Je bent mijn ontwikkelaar én controleur voor deze kleine ronde (geen Antigravity). Ik ben geen ervaren programmeur: leg keuzes kort uit in gewoon Nederlands. Ik ben er niet bij: stel geen vragen, kies de veiligste aanpak en zet die in je samenvatting.

## Lees eerst
1. `README.md` en `AGENTS.md` / `CLAUDE.md` als die er zijn.
2. `docs/r02-1-eisen.md`: **dit is de maatstaf.**
3. `docs/r01-1-eisen.md` en `docs/r01-5-review.md`: het host-tempo moet blijven werken.
4. De code: `src/game/` (engine, types, rules, public), `src/phone/PhoneApp.tsx`, `src/tv/TvApp.tsx`.

## Aandachtspunten
- `settings.drinking` is nu aan/uit. Zorg in `migrate` dat een oud bewaard spel met drankspel aan als Medium telt.
- De slokaantallen staan nu los in `applyRevealDrinks`, `applyStandingsDrinks` en het oordeel van de host. Zet ze bij elkaar in één tabel per niveau.
- Medium is bewust lichter dan wat nu live staat.
- Het eindoverzicht toont nu al een klein 🍺-getal, maar niet bij wie de bak trekt, en de telefoon heeft geen lijst.
- De beginner wordt nu bepaald met `oldestStartIndex`; gebruik voor loten de bestaande seed (`rng`), zodat herladen dezelfde uitkomst geeft.

## Werken
- Branch `r02-drankniveaus` vanaf de laatste `main`.
- Niets bouwen wat niet in de eisen staat; ideeën als suggestie in de review.
- Geen tests aanpassen om ze groen te krijgen. Tests die oude aantallen controleren mag je naar de nieuwe tabel bijwerken. Voeg tests toe voor A, B en C.
- Supabase niet aanraken; geen geheimen of `.env`-bestanden in git.

## Testen
- `npm run build`, `npm test`, `npm run e2e` groen.
- Met de nep-speler (`/tv?nep=1&net=lokaal`) elk gewijzigd scherm bekijken op tv en 390×844, ook met 10 spelers en met teams; 0 console-errors, geen horizontale scroll; screenshots in `docs/screenshots/r02/`.

## Afronden en live zetten
1. Schrijf `docs/r02-5-review.md` (per eis A1–C4) en werk `README.md` bij.
2. Alles groen: merge naar `main`, push, controleer dat de Vercel-deployment READY is en dat https://tune-timeline.vercel.app de nieuwe versie draait (max 2 herstelpogingen).
3. Eindig met een korte samenvatting in het Nederlands, inclusief wat ik zelf nog moet proberen.
