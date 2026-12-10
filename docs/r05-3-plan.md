# Plan ronde 05: meldingenlijst, agenda-koppeling en meldingen testen

*Branch: r05-meldingenlijst-agenda-koppeling · Uitvoering: in rondes*

## Wat ik heb gelezen
- `AGENTS.md`: statische HTML/CSS/JS in `public/`, CommonJS functies in `api/`, gedeeld Supabase-project (`sd_`-prefix, RLS aan, alleen Claude Code voert migraties uit), geen geheimen in de repo, geen echte meldingen tijdens testen.
- `docs/r05-1-eisen.md` & `docs/r05-2-opdracht-antigravity.md`: eisen G1–G3, H1, H4, Z1–Z5 bouwen/testen (H2 en H3 doet Claude Code bij de controle); dinsdagtijd (`12:00`) en live planning niet aanpassen.
- `docs/r03-3-plan.md`, `docs/r04-4-rapport.md`, `docs/r04-5-review.md` & `docs/r03-0-onderzoek-ui.md` (hoofdstuk 6): mobiel houdt 5 hoofdtabs, iPad blijft persoonloos (geen belletje/meldingenlijst), MacBook houdt 4 zijbalkgroepen.
- `api/_push-helper.js`, `api/_notify-channel.js`, `api/notifications/cron.js`, `api/notifications/event.js` en `api/agenda/[token].js`: meldingen worden al gelogd in `sd_melding_logs` en `sd_agenda_melding_logs`, en `webpush.sendNotification` accepteert `{ TTL, urgency }` maar krijgt nu nog geen bewaartijd mee.

## Techniek (mijn keuzes)
- Stack: bestaande statische HTML/CSS/JS (`public/`, geen build-stap), CommonJS serverfuncties (`api/`) en Node-tests (`tests/*.test.js`).
- Datamodel: additieve uitbreiding van bestaande tabellen: kolom `gelezen_op` op `sd_melding_logs` en `sd_agenda_melding_logs`, plus 4 booleaanse voorkeurkolommen op `sd_agenda_tokens` (`toon_huisactiviteiten`, `toon_samen_eten_woonkamer`, `toon_verjaardagen`, `toon_huistaak`). Toegang voor huisgenoten verloopt via `SECURITY DEFINER`-functies die filteren op `sd_current_huisgenoot_id()` en `actief = true`.
- Schermopbouw: belletje met ongelezen-badge in de mobiele bovenbalk (`#phone-header`, naast naam-pil; nooit op iPad of MacBook), dat een mobiel subscherm opent (`public/js/r05-ui.js`) zonder 6e tab; in *Meer → Agenda op je telefoon* komen aan/uit-schakelaars onder **Huis** en **Persoonlijk**.

## Fases
- Fase 1 (r03): navigatie en anytimer-omwisseling (afgerond en live).
- Fase 2 (r04): verjaardagen, samen eten, woonkamer en boodschappen (afgerond en live).
- Fase 3 (deze ronde — r05): `G1`, `G2`, `G3`, `H1`, `H4` en `Z1`–`Z5` (`H2` en `H3` doet Claude Code bij de controle).

## Aanpak in gewone taal
Ik gebruik de bestaande meldingenlogboeken als bron voor de meldingenlijst in de app, zodat elke gemiste melding alsnog zichtbaar is wanneer je de app opent. Per melding bewaren we of je hem hebt gelezen, en als je erop tikt ga je direct naar het juiste tabblad (Taken, Ruilen of Agenda). Voor de agenda-koppeling breid ik de geheime linktabel uit met 4 schakelaars zodat je bestaande link direct de gewenste onderdelen toont zonder hem opnieuw toe te voegen. Daarnaast voeg ik per soort melding een passende bewaartijd (TTL) toe voor pushmeldingen en test ik alle huistaakmeldingen met gesimuleerde datums en `dry_run`.

## Stappen
| # | Stap | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 0 | Branch, plan en rapport aanmaken | — | `docs/r05-3-plan.md`, `docs/r05-4-rapport.md` | git status & push |
| 1 | SQL-migratie & SQL-tests | G1, G2, G3, Z2 | `supabase/migration_r05.sql`, `tests/r05-sql-migratie.test.js` | `npm test` |
| 2 | Pure logica, ICS-filter, Push-TTL, H1/H4-tests | G1–G3, H1, H4, Z1, Z4 | `public/js/r05-logica.js`, `api/_push-helper.js`, `api/_notify-channel.js`, `api/agenda/[token].js`, `api/notifications/cron.js`, `api/notifications/event.js`, `tests/r05-*.test.js` | `node --check` + `npm test` |
| 3 | UI: belletje, meldingenlijst & agenda-schakelaars | G1–G3, Z1 | `public/js/api.js`, `public/js/r05-ui.js`, `public/js/settings.js`, `public/js/app.js`, `public/index.html`, `public/sw.js`, `public/css/style.css`, `tests/r05-ui-integratie.test.js` | `node --check` + `npm test` |
| 4 | Mock-server & browsercontrole + screenshots | G1–G3, Z3 | `tests/mock/server.js`, `docs/screenshots/r05/*.png` | browser op 390×844, 1024×768, 1194×834 (donker & licht) |
| 5 | Documentatie, H1/H4-uitleg & eindrapport | H1, H4, Z4, Z5 | `README.md`, `AGENTS.md`, `docs/r05-4-rapport.md` | `npm test` + `git status` |

## Data (Supabase)
- Additieve kolommen: `gelezen_op` op `sd_melding_logs` en `sd_agenda_melding_logs`; `toon_huisactiviteiten` (standaard `true`), `toon_samen_eten_woonkamer` (`false`), `toon_verjaardagen` (`false`), `toon_huistaak` (`true`) op `sd_agenda_tokens`.
- Nieuwe/bijgewerkte RPC's (prefix `sd_`, `SECURITY DEFINER`, `SET search_path = public`, alleen `authenticated, service_role`): `sd_get_mijn_meldingen`, `sd_mark_melding_gelezen`, `sd_mark_alle_meldingen_gelezen`, `sd_get_or_create_agenda_token`, `sd_set_agenda_voorkeuren`.
- RLS: blijft ingeschakeld op alle tabellen; directe leestoegang tot meldinglogs blijft alleen voor admin, huisgenoten lezen alleen hun eigen meldingen via `sd_current_huisgenoot_id()`.
- Migratiebestand: `supabase/migration_r05.sql` (additief, idempotent; niet uitgevoerd op de echte database).

## Keuzes en aannames
- **Belletje in de mobiele bovenbalk (`#phone-header`):** In plaats van op Vandaag alleen staat het belletje rechts in de vaste mobiele bovenbalk (altijd bij de hand vanaf elk mobiel scherm, behalve iPad en MacBook), met een duidelijke ongelezen-badge. Op Vandaag zelf blijft de layout zo rustig en blijft `+1 Bier turven` boven de vouw.
- **Bron meldingenlijst (`sd_melding_logs` + `sd_agenda_melding_logs`):** Beide bestaande tabellen worden gecombineerd in `sd_get_mijn_meldingen` (max. 30 nieuwste items) met behoud van `sd_`-prefix en zonder dubbele opslag. Meldingen zonder push-abonnement of terwijl de telefoon uit stond staan toch als logregel in de database en verschijnen dus alsnog in de lijst (ook `status = 'no_channel'` of `'no_subscription'`).
- **Agenda-voorkeuren standaardwaarden:** Bestaande rijen in `sd_agenda_tokens` krijgen automatisch `toon_huisactiviteiten = true`, `toon_huistaak = true`, `toon_samen_eten_woonkamer = false`, `toon_verjaardagen = false`, zodat bestaande agenda-links precies hetzelfde blijven werken tot iemand zelf een schakelaar omzet.
- **Samen eten en woonkamer in ICS:** Eetpolls worden als hele-dagafspraak (`Samen eten: ...`) geëxporteerd en woonkamerreserveringen als tijdblok (`Woonkamer: <naam>`) inclusief ondersteuning voor na middernacht (`eind_volgende_dag`).
- **Push-bewaartijd (TTL):** Korte tijdgebonden meldingen zoals eetpoll, verjaardag en vrijdag-vuilnis krijgen 12 uur (`43200 s`); maandag-huistaak en prikker-deadline 24 uur (`86400 s`); dinsdagherinnering en checker-afvink 48 uur (`172800 s`); ruilverzoeken en huisactiviteiten 72 uur (`259200 s`); testmelding 5 minuten (`300 s`).

## Wat ik niet kan doen
- `supabase/migration_r05.sql` uitvoeren op de echte Supabase-database (dat doet Claude Code na controle).
- Eis H2 (GitHub-workflow `huistaken-meldingen.yml`, `CRON_SECRET` en recente workflow-runs controleren) en H3 (echte testmelding alleen naar Josse) — deze zijn expliciet voor Claude Code bij de controle.
- Branch `r05-meldingenlijst-agenda-koppeling` mergen naar `main` (alleen Claude Code merget).
