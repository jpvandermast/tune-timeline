# Opdracht voor Claude Code: ronde 03, pauze met groot kaartje

Je bent mijn ontwikkelaar én controleur voor deze kleine ronde (geen Antigravity). Leg keuzes kort uit in gewoon Nederlands. Ik ben er niet bij: stel geen vragen, kies de veiligste aanpak en zet die in je samenvatting.

## Lees eerst
1. `README.md` en `AGENTS.md` / `CLAUDE.md` als die er zijn.
2. `docs/r03-1-eisen.md`: **dit is de maatstaf.**
3. `docs/r01-1-eisen.md` en `docs/r02-5-review.md`: host-tempo en drankniveaus moeten blijven werken.
4. `src/game/` (vooral `afterReveal`, `holdOrTimer`, `proceed`, `resume`, `TIMES`), `src/phone/PhoneApp.tsx`, `src/tv/TvApp.tsx`.

## Aandachtspunten
- Zonder slokken gelden nu `TIMES.reveal` (5 s) en `TIMES.objectionResult` (2,5 s), en `proceed` doet niets zonder `waitProceed`.
- De tv-animaties (kaart omdraaien, vliegen bij stelen) moeten eerst af kunnen spelen.

## Werken
- Branch `r03-pauze-kaartje` vanaf de laatste `main`.
- Niets bouwen wat niet in de eisen staat. Geen tests aanpassen om ze groen te krijgen; tests die de oude wachttijden controleren mag je bijwerken. Voeg tests toe voor A, B en C.
- Supabase niet aanraken; geen geheimen in git.

## Testen
- `npm run build`, `npm test`, `npm run e2e` groen.
- Met de nep-speler elk gewijzigd scherm bekijken op tv en 390×844, ook met 10 spelers en teams; 0 console-errors, geen horizontale scroll; screenshots in `docs/screenshots/r03/`.

## Afronden en live zetten
1. Schrijf `docs/r03-5-review.md` (per eis A1–C3) en werk `README.md` bij.
2. Alles groen: merge naar `main`, push, controleer dat de Vercel-deployment READY is en https://tune-timeline.vercel.app de nieuwe versie draait (max 2 herstelpogingen).
3. Eindig met een korte samenvatting en wat ik zelf nog moet proberen.
