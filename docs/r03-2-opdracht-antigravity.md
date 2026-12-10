# Opdracht voor Antigravity: ronde 03, nieuwe navigatie, anytimer-fix en nieuwe functies

Je bent de orchestrator: jij plant, ontwerpt en bepaalt de techniek (datamodel, schermopbouw, fases), en jij laat het daarna bouwen. Ik heb beschreven wát ik wil; hoe het gebouwd wordt is aan jou. Leg je keuzes kort uit in gewoon Nederlands; ik ben geen ervaren programmeur.

## Lees eerst
1. `AGENTS.md`
2. `docs/r03-1-eisen.md`: **dit is de maatstaf.** Bij twijfel gaat dit voor.
3. `docs/r03-0-onderzoek-ui.md`: het UI-onderzoek (indeling per apparaat, ontwerpregels in hoofdstuk 6, tikdoelen in hoofdstuk 7). De eisen volgen optie A voor de telefoon.
4. `docs/r02-4-rapport.md` en `docs/r02-5-review.md` voor wat er al is (anytimers, bak-tijden, agenda, meldingen).
5. `README.md` en de code in `public/`, `api/`, `supabase/` en `tests/`.

## Uitgangspunten
- Werk op een **nieuwe branch `r03-navigatie-en-functies`** vanaf de laatste `main`. Niet mergen naar `main`, geen force-push, geen productie-deploy. Claude Code controleert en merget.
- Bouw voort op de bestaande code, stijl en data. Gooi niets weg wat werkt. De app staat live op de telefoons van 11 huisgenoten: er mag geen functie verdwijnen (zie eis B8).
- Supabase is gedeeld met de studiewebsite: alleen `sd_`, nieuwe migratie `supabase/migration_r03.sql`, additief en idempotent, RLS aan, geen Auth-instellingen of andere tabellen aanraken. **Voer migraties niet uit op de echte database**; dat doet Claude Code.
- De eenmalige omwisseling van anytimers (eis A4 en A5) moet **zelf-beschermd** zijn: een tweede keer draaien mag niets meer wijzigen. Test hem op een lokale kopie met precies dezelfde vorm als de echte data (25 rijen `beschikbaar` met bron `admin`).
- Geen geheimen in de repo. Nieuwe env-variabelen alleen als naam in `.env.example`.
- **Er gaan geen echte meldingen of mails naar huisgenoten** tijdens bouwen en testen. Test meldinglogica met `dry_run` en een gesimuleerde datum (zie `api/notifications/cron.js`). Meldingen staan op productie aan: raak de live planning niet aan.
- **Ik ben er niet bij.** Stel geen vragen en wacht nergens op. Probeer alles eerst zelf; wat echt niet lukt, zet je onder "Kon ik niet" in het rapport en je gaat door. Is iets in de eisen onduidelijk, kies dan het veiligste en zet keuze en reden onder "Keuzes en aannames" in het plan. Stop alleen als twee eisen elkaar tegenspreken of er geen redelijke keuze is: zet dat dan uitgebreid bovenaan het rapport, commit en push wat er is, en eindig met de korte prompt voor Claude Code. Probeer een probleem maximaal drie keer.
- Commit en push de branch na elke afgeronde stap.

## Wat je bouwt
Alle eisen in `docs/r03-1-eisen.md` (A t/m H en Z). Hoe je ze bouwt bepaal jij in je plan: techniek, volgorde en fases. Verwijs in plan en rapport naar de eisnummers (A1, B2…).

Let op deze valkuilen:
- **Anytimers (A):** de huidige code berekent de matrix met rij = houder (`berekenHuisMatrix` in `public/js/anytimers-logica.js`, getoond in `admin.js` en `anytimers.js`). De kopregel kapt namen af (`slice(0, 4)`). De data in `sd_anytimers` en `sd_anytimer_correcties` is volgens het oude model ingevoerd; de eisen leggen de nieuwe betekenis vast. Draai niet óók de code om zonder de data om te wisselen: dan wijst "Op mij" en "Van mij" de verkeerde kant op.
- **Navigatie (B):** er is één plek voor navigatie-state (`app.js`). Maak één herbruikbare onderbalk- en segmentbalk-component, geen losse kopieën. Verplaats schermen, schrijf ze niet opnieuw als dat niet hoeft.
- **iPad (B14 tot en met B16):** bouw het aanmaken van poll, reservering en boodschap op het bestaande iPad-patroon (zie de `sd_ipad_…`-functies en "Wie ben je?" met 60-seconden-reset in `anytimers.js`/`bak-tijden.js`), zonder nieuwe tabs in de bovenbalk.
- **Meldingen (C, D, G, H):** gebruik het bestaande pad (`api/_push-helper.js`, `api/_notify-channel.js`, dedup, pauzefunctie). De dagelijkse planning draait via `.github/workflows/huistaken-meldingen.yml` en roept `/api/notifications/cron` aan; het uur van de verjaardagsmelding (10:00) valt in de bestaande dagelijkse run.
- **Agenda-link (G2, G3):** de link wordt server-side gebouwd (`api/agenda/[token].js`). Houd de bestaande link werkend.

## Niet doen
- Niets bouwen wat niet in de eisen staat (ideeën → "Suggesties" in het rapport).
- Geen tests aanpassen of verwijderen om ze groen te krijgen. Alleen tests die de **oude anytimer-richting** vastleggen pas je aan (eis A8), met uitleg in het rapport.
- Geen zesde hoofdtab, geen hamburgermenu, geen Vandaag of pop-ups op de huis-iPad en geen nieuwe tabs op de iPad.

## Testen
- `npm install` en `npm test` groen, met nieuwe tests voor de nieuwe logica (verjaardagen, eetpoll, reserveringsoverlap, boodschappen, omwisseling, agenda-filter).
- Browser-agent: elk gewijzigd of nieuw scherm op 390x844, 1024x768 en 1194x834, in donker en licht; 0 console-errors, geen horizontale scroll; screenshots in `docs/screenshots/r03/`.
- Meldingen alleen met `dry_run` en gesimuleerde datums.

## Afronden
1. Eerst je plan in `docs/r03-3-plan.md` (techniek, fases, keuzes en aannames), daarna zonder wachten doorbouwen. Ik hoef het niet goed te keuren.
2. Bij "in rondes": knip het werk in fases en bouw in deze ronde alleen fase 1. Zet de resterende fases met hun eisnummers onder "Fases" in het plan, zodat Claude Code ze in ronde r04 kan zetten.
3. `docs/r03-4-rapport.md` bijhouden volgens de skill app-bouwen (per eis + "Kon ik niet" + tabel "functie → nieuwe plek").
4. `README.md` bijwerken.
5. Eindigen met de korte prompt voor Claude Code.
