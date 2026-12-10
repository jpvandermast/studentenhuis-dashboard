# Opdracht voor Antigravity: ronde 05, meldingenlijst, agenda-koppeling en meldingen testen

Je bent de orchestrator: jij plant, ontwerpt en bepaalt de techniek, en laat het daarna bouwen. Leg je keuzes kort uit in gewoon Nederlands; Josse is geen ervaren programmeur.

## Lees eerst
1. `AGENTS.md`
2. `docs/r05-1-eisen.md`: **de maatstaf.** Bij twijfel gaat dit voor.
3. `docs/r03-3-plan.md` (fase 3), `docs/r04-4-rapport.md` en `docs/r04-5-review.md` voor wat er in ronde 04 live is gegaan.
4. `docs/r03-0-onderzoek-ui.md` (ontwerpregels hoofdstuk 6).
5. De meldingencode: `api/_push-helper.js`, `api/_notify-channel.js`, `api/notifications/cron.js`, `api/notifications/event.js`, en de agenda-link (ICS) in `api/`.

## Uitgangspunten
- Nieuwe **branch `r05-meldingenlijst-agenda-koppeling`** vanaf de laatste `main`. Niet mergen, geen force-push, geen productie-deploy.
- Supabase is gedeeld: alleen `sd_`, nieuwe migratie `supabase/migration_r05.sql`, additief en idempotent, RLS aan, uitvoerrechten expliciet intrekken voor `anon`/`authenticated` waar nodig. **Voer de migratie niet uit**; dat doet Claude Code.
- H2 en H3 doet Claude Code bij de controle; jij bouwt G1–G3 en doet H1 en H4.
- **Geen echte meldingen of mails naar huisgenoten.** Alleen `dry_run` en gesimuleerde datums. Raak de live planning niet aan en wijzig de dinsdagtijd niet.
- **Josse is er niet bij.** Stel geen vragen; kies bij twijfel het veiligste en noteer het in het plan. Wat niet lukt → "Kon ik niet" in het rapport. Commit en push na elke stap.

## Niet doen
- Niets bouwen wat niet in de eisen staat (ideeën → "Suggesties").
- Geen tests aanpassen of verwijderen om ze groen te krijgen.

## Testen
- `npm test` groen, met nieuwe tests.
- Browser via de mock-server (`node tests/mock/server.js`, uitbreiden waar nodig): elk nieuw of gewijzigd scherm op 390x844, 1024x768 en 1194x834, donker en licht; 0 console-errors, geen horizontale scroll; screenshots in `docs/screenshots/r05/`.

## Afronden
1. Eerst `docs/r05-3-plan.md`, daarna zonder wachten bouwen.
2. `docs/r05-4-rapport.md` volgens de skill app-bouwen (per eis + "Kon ik niet"), met de H1-uitkomst en de H4-uitleg in gewone taal.
3. `README.md` en `AGENTS.md` bijwerken.
4. Eindigen met de korte prompt voor Claude Code.
