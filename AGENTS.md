# Regels voor AI-agents in dit project (studentenhuis-dashboard, Huize Simba)

Gelezen door Antigravity (Gemini) en Claude Code. Werkwijze: Claude chat schrijft eisen en opdrachten in `docs/`, Antigravity bouwt op een branch, Claude Code controleert en merget.

## Project
- Dashboard en huisapp voor studentenhuis Huize Simba (turven, huistaken, agenda, meldingen, verjaardagen, samen eten, woonkamer reserveren en boodschappenlijst; mobiel, huis-iPad en MacBook-beheer).
- Designsysteem: volg altijd [`DESIGN.md`](DESIGN.md) en daarna `../../Designsysteem/01-regels.md` (bij verschil gaat `DESIGN.md` voor). Kleuren en maten staan op één plek: `public/css/thema.css`, `public/css/basis.css` en `public/css/app.css`.
- Indeling (ronde 06):
  - **Telefoon:** 5 hoofdtabs (**Vandaag | Turven | Taken | Agenda | Meer**, max. 3 segmenten per tab). Belletje rechtsboven op Vandaag. Boodschappen en Jaaroverzicht openen als paneel vanuit Vandaag of Meer.
  - **Huis-iPad (liggend):** balk links met 6 onderdelen (**Turven | Bak tijden | Anytimers | Taken | Agenda | Meer**). Turven is het beginscherm. "Wie ben je?" alleen bij toevoegen aan agenda/boodschappen (vervalt bij sluiten of na 60s). Automatisch donker 20:00–08:00 NL.
  - **MacBook (beheer):** balk links in 5 groepen (*Overzicht*, *Huis*, *Turven*, *Planning*, *App*; 12 onderdelen). Tabellen met 400px zijpaneel rechts (`public/js/macbook.js`; `public/js/admin.js` is een dunne brug).
- Ronde 06 modules: `public/js/ds-icons.js`, `public/js/ds-ui.js`, `public/js/r06-logica.js`, `public/js/macbook.js`, `public/css/thema.css`, `public/css/basis.css`, `public/css/app.css`, `supabase/migration_r06.sql` en `supabase/migration_r06_na_live.sql`.
- Ronde 07: `supabase/migration_r07.sql` (wie drinkt mee op een huisactiviteit). `sd_r07_drinkers` is de enige plek die bepaalt wie het bier betaalt; `getActivityDrinkers` in `public/js/activiteit-kosten.js` volgt dezelfde regel. Draai je `migration_r01.sql` ooit opnieuw, draai dan daarna `migration_fix_close_month_rechten.sql` en `migration_r07.sql`. Test: `sh tests/db/r07-draaien.sh`.
- Ronde 08: `supabase/migration_r08.sql` (`sd_taak_beurt_statussen` per taak+beurt, `sd_prijswijzigingen` met ingangsdatum/undo, `sd_r08_*`). `buildWeekTaskStatusRows` in `public/js/r06-logica.js` is de gedeelde statusrekenaar voor alle schermen. Test: `sh tests/db/r08-draaien.sh`.
- Eerdere modules (nog actief in r06-stijl): `public/js/r04-logica.js`, `public/js/r04-ui.js`, `public/js/r05-logica.js`, `public/js/r05-ui.js`, `public/js/bak-tijden.js`, `public/js/anytimers.js`, `public/js/huistaken.js`, `public/js/agenda.js`, `public/js/datumprikker.js`, `public/js/vandaag.js`, `public/js/settings.js`, `public/js/nav-ui.js`, `public/js/clock-wakelock.js` en lokale testserver `tests/mock/server.js`.
- Stack: statische HTML/CSS/JS in `public/` (geen build-stap), serverfuncties in `api/` (Node, CommonJS) · Hosting: Vercel · Database: Supabase (gedeeld).
- Taal: alles in het Nederlands (interface, teksten, commits, documenten).
- Josse is geen programmeur: leg keuzes kort uit in gewone taal.

## Commando's
- Installeren: `npm install` · Testen: `npm test` (= `node --test "tests/*.test.js"`) · Lokaal draaien: `vercel dev` · Lokale mock-server: `node tests/mock/server.js`
- Er is geen build-stap: Vercel serveert `public/` en draait `api/**` als functies.

## Werkwijze
- Opdrachten en rapporten staan in `docs/` (`rNN-1-eisen.md` is altijd de maatstaf).
- Bouw op een eigen branch `rNN-<korte-naam>`, nooit op `main`, nooit force-push. Alleen Claude Code merget naar `main`, na controle.
- Bouw alleen wat in de eisen staat. Ideeën → "Suggesties" in het rapport.
- Pas geen tests aan of verwijder ze niet om ze groen te krijgen.

## Serverfuncties (`api/`)
- Bestanden zijn CommonJS (`require`/`module.exports`). Een pakket dat alleen als ES-module bestaat (zoals `web-push` 4.x) laad je **nooit** met `require()` bovenin het bestand: dat crasht op Vercel de hele functie (`ERR_REQUIRE_ESM`, HTTP 500). Gebruik een dynamische `import()` binnen een async functie (zie `loadWebPush()` in `api/_push-helper.js`).
- `tests/api-laden.test.js` controleert dat elk `api/**/*.js`-bestand laadt. Die test moet groen blijven.

## Supabase (gedeeld met Josse' studiewebsite!)
- Project `tzqeokyogankvajfehul`. Prefix voor alles in deze app: `sd_` (tabellen, functies, policies, views, triggers).
- Migraties in `supabase/` als nieuw bestand per ronde (bijv. `migration_r01.sql`): additief en idempotent (`IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP POLICY IF EXISTS`). Voer geen SQL opnieuw uit die al gedraaid heeft.
- Nooit iets zonder `sd_`-prefix wijzigen of verwijderen. RLS aan op elke tabel.
- Geen Auth-instellingen wijzigen (Site URL, providers, e-mailsjablonen): die gelden ook voor de studiewebsite. Redirect URLs voegt Josse zelf toe.
- Alleen Claude Code voert migraties uit, na de controle.

## Geheimen
- Nooit in code, git of chat. Alleen in Vercel Environment Variables (Production én Preview). Namen staan in `.env.example`, zonder echte waarden.

## Vaste afspraken
- Admin-inlogadres: `huizesimba1@gmail.com`. Mailafzender: de waarde van `GMAIL_USER` (nu `huizesimba2@gmail.com`).
- Meldingen aan huisgenoten staan op productie **aan**. Planning (10 dec 2026, akkoord Josse): Vercel Cron in `vercel.json` (`0 9 * * *` = 10:00 verjaardagen, `0 16 * * *` = 17:00 huistaken ma/di/vr + datumprikker sluit morgen; in zomertijd een uur later) met `.github/workflows/huistaken-meldingen.yml` als reserve. Dubbele runs zijn veilig door de `dedup_key`. De 7-dagenherinnering voor huisactiviteiten is op verzoek van Josse vervallen. Raak de live planning niet aan zonder akkoord.
- De maandafsluiting (`/api/monthly-close`) staat sinds 23 december 2026 **aan** (akkoord Josse): Vercel Cron in `vercel.json` (`0 1 1 * *` = de 1e om 02:00 in de winter, 03:00 in de zomer), met `.github/workflows/maandafsluiting.yml` als reserve (`0 7 1 * *`). Eerste keer: 1 januari 2027, over december 2026. Een maand sluit maar één keer af. **Roep dit adres en `sd_close_month` nooit aan als test:** dat sluit echt een maand af en verstuurt mails. `sd_close_month` is alleen voor de server en beheerders (`supabase/migration_fix_close_month_rechten.sql`); gebruik in een `SECURITY DEFINER`-functie nooit `current_user` als rechtencontrole. Productie niet opnieuw bouwen zonder akkoord van Josse.
- Geen echte meldingen of mails naar huisgenoten tijdens het testen: test meldinglogica uitsluitend met `dry_run` en gesimuleerde datums.
