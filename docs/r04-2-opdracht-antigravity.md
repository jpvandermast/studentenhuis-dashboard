# Opdracht voor Antigravity: ronde 04, verjaardagen, samen eten, woonkamer en boodschappen

Je bent de orchestrator: jij plant, ontwerpt en bepaalt de techniek, en laat het daarna bouwen. Leg je keuzes kort uit in gewoon Nederlands; Josse is geen ervaren programmeur.

## Lees eerst
1. `AGENTS.md`
2. `docs/r04-1-eisen.md`: **de maatstaf.** Bij twijfel gaat dit voor.
3. `docs/r03-3-plan.md` (fase 2 was daar al uitgewerkt), `docs/r03-4-rapport.md` en `docs/r03-5-review.md` voor wat er in ronde 03 live is gegaan.
4. `docs/r03-0-onderzoek-ui.md` (ontwerpregels hoofdstuk 6, tikdoelen hoofdstuk 7).
5. `README.md` en de code in `public/`, `api/`, `supabase/` en `tests/`.

## Uitgangspunten
- Nieuwe **branch `r04-verjaardagen-eten-woonkamer-boodschappen`** vanaf de laatste `main`. Niet mergen, geen force-push, geen productie-deploy.
- Bouw voort op de indeling uit ronde 03: `nav-ui.js` (onderbalk en segmentbalk), `vandaag.js`/`vandaag-logica.js`, `settings.js` (Meer), `agenda.js`, `macbook.js`/`admin.js`. Haak de nieuwe onderdelen daar in; maak geen losse kopieën van navigatie.
- Supabase is gedeeld: alleen `sd_`, nieuwe migratie `supabase/migration_r04.sql`, additief en idempotent, RLS aan. Trek bij nieuwe `SECURITY DEFINER`-functies het uitvoerrecht expliciet in voor `anon`/`authenticated` waar die de functie niet mogen gebruiken (`REVOKE … FROM PUBLIC` alleen is in Supabase niet genoeg). **Voer de migratie niet uit**; dat doet Claude Code.
- iPad-acties (B14–B16) op het bestaande iPad-patroon (`sd_ipad_…`-functies, "Wie ben je?" met 60-seconden-reset), zonder nieuwe tabs.
- Meldingen (C4, D3, H5) via het bestaande pad (`api/_push-helper.js`, `api/_notify-channel.js`, dedup, pauzefunctie); de verjaardagsmelding van 10:00 valt in de bestaande dagelijkse run van `.github/workflows/huistaken-meldingen.yml`. Raak de planning zelf niet aan.
- **Geen echte meldingen of mails naar huisgenoten.** Test alleen met `dry_run` en gesimuleerde datums.
- **Josse is er niet bij.** Stel geen vragen; kies bij twijfel het veiligste en noteer het onder "Keuzes en aannames" in het plan. Wat echt niet lukt → "Kon ik niet" in het rapport. Commit en push na elke stap.

## Wat je bouwt
Alle eisen in `docs/r04-1-eisen.md`. Uitvoering "in rondes": blijkt het te veel voor één ronde, knip het dan in je plan en bouw alleen het eerste deel; zet de rest met eisnummers onder "Fases".

## Niet doen
- Niets bouwen wat niet in de eisen staat (ideeën → "Suggesties").
- Geen G1–G3 of H1–H4 (dat is ronde 05).
- Geen tests aanpassen of verwijderen om ze groen te krijgen.

## Testen
- `npm test` groen, met nieuwe tests voor de nieuwe logica.
- Browser: elk nieuw of gewijzigd scherm op 390x844, 1024x768 en 1194x834, donker en licht; 0 console-errors, geen horizontale scroll; screenshots in `docs/screenshots/r04/`.
- Commit de mock-server waarmee je test (bijv. `tests/mock/`), met uitleg in het rapport hoe je hem start.

## Afronden
1. Eerst `docs/r04-3-plan.md`, daarna zonder wachten bouwen.
2. `docs/r04-4-rapport.md` volgens de skill app-bouwen (per eis + "Kon ik niet").
3. `README.md` bijwerken.
4. Eindigen met de korte prompt voor Claude Code.
