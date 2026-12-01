# Plan ronde 01: fixes, agenda met aanwezigheid, datumprikker, turven voor huisactiviteit en livegang

*Branch: `r01-agenda-prikker-fixes` · Uitvoering: in één keer*

## Wat ik heb gelezen
- `AGENTS.md`, `docs/r01-1-eisen.md` (maatstaf) en `docs/r01-2-opdracht-antigravity.md`.
- `docs/r00-crashfix-claude-code.md`, `../fixes-ronde-2/21-briefing-voor-claude-chat.md` en `22-uitgeschakeld-tot-livegang.md`.
- Bestaande database (`supabase/schema.sql`, `supabase/migration_ronde_2.sql`), serverroutes (`api/**`), GitHub Actions (`.github/workflows/huistaken-meldingen.yml`) en frontend (`public/js/*.js`, `public/index.html`, `public/css/style.css`).
- Bestaande 4 testbestanden in `tests/` gedraaid: alle 4 zijn groen.

## Aanpak in gewone taal
Ik bouw ronde 01 in vijf overzichtelijke onderdelen op branch `r01-agenda-prikker-fixes` (vanaf de laatste `ronde-2`). Eerst los ik de inlog- en wachtwoordfixes op (wachtwoord vergeten met juiste app-URL, admin-reset naar `huizesimba`, afzenderteksten naar `huizesimba2@gmail.com`). Daarna breid ik de agenda uit met genodigden, datumwijzigingen, aanwezigheid (Ja/Nee), een rustige niet-blokkerende pop-up bovenaan "Mijn taak" op mobiel en meldingen via push of e-mail (met dagelijkse herinnering via GitHub Actions). Vervolgens bouw ik de datumprikker binnen het tabblad Agenda, gevolgd door het turven voor een huisactiviteit (met 05:00-venster en eerlijke kostenverdeling tot op de cent bij de maandafsluiting). Alle nieuwe schermen volgen de Warm Huisbord-stijl, Apple Agenda-stijl en de `apple-design`-principes. Na elk onderdeel draai ik de tests, commit en push ik, en werk ik `docs/r01-4-rapport.md` bij.

## Stappen
| # | Stap | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 1 | Fixes: wachtwoord vergeten, admin reset, afzenderteksten, account-test | B1–B5 | `api/auth/reset-password.js`, `api/admin/reset-password.js`, `public/js/api.js`, `public/js/settings.js`, `public/js/admin.js`, `.env.example`, `tests/r01-auth-admin.test.js` | `npm test` (incl. `api-laden.test.js` + mocks voor create-account/reset) |
| 2 | Agenda, aanwezigheid, pop-up & meldingen | C1–C6, D1–D8 | `supabase/migration_r01.sql`, `api/_notify-channel.js`, `api/notifications/event.js`, `api/notifications/cron.js`, `.github/workflows/huistaken-meldingen.yml`, `public/js/agenda.js`, `public/js/huistaken.js`, `public/js/admin.js`, `public/js/api.js`, `public/css/style.css` | `npm test` (pop-up-logica, 7-dagenherinnering, geen dubbele meldingen) |
| 3 | Datumprikker in Agenda | E1–E9 | `supabase/migration_r01.sql`, `public/js/datumprikker.js`, `public/js/agenda.js`, `public/js/api.js`, `public/index.html`, `public/css/style.css` | `npm test` (beste datum, deadline, RLS-check op SQL) |
| 4 | Turven voor huisactiviteit & kostenverdeling | F1–F6 | `supabase/migration_r01.sql`, `public/js/activiteit-kosten.js`, `public/js/app.js`, `public/js/offline.js`, `public/js/jaaroverzicht.js`, `api/monthly-close.js`, `tests/r01-activiteit-kosten.test.js` | `npm test` (kostenverdeling, 05:00-venster, 0 deelnemers, afronding, ongedaan) |
| 5 | Livegang-check, browsertests & afronding | L1–L9 | `docs/r01-4-rapport.md`, `README.md`, `../README.md`, `docs/screenshots/r01/` | `npm test` + browser-agent op 390×844, 1024×768, 1440×900 (donker & licht) |

## Data (Supabase)
- **Nieuwe tabellen (prefix `sd_`, RLS aan):**
  - `sd_activiteit_genodigden` (koppeling activiteit ↔ huisgenoot + `uitgenodigd_op`), `sd_activiteit_aanwezigheid` (Ja/Nee + tijdstip).
  - `sd_datumprikkers`, `sd_datumprikker_genodigden`, `sd_datumprikker_opties`, `sd_datumprikker_antwoorden` (Ja/Misschien/Nee + opmerking).
  - `sd_agenda_melding_logs` (dedup-log per melding/huisgenoot/kanaal zodat niets dubbel gaat).
- **Additieve kolommen op bestaande tabellen:**
  - `sd_activiteiten`: `voor_iedereen`, `uitgenodigd_op`, `datum_gewijzigd_op`, `gemaakt_door_id`, `prikker_id`.
  - `sd_turven`: `activiteit_id` (nullable FK naar `sd_activiteiten` met `ON DELETE RESTRICT`), `geturfd_door_id` (nullable FK), en `huisgenoot_id` mag `NULL` zijn wanneer `activiteit_id IS NOT NULL` (zodat activiteit-turfs nooit op iemands eigen rekening komen).
  - `sd_maandoverzichten`: `activiteiten_overzicht jsonb`.
  - `sd_maandoverzicht_regels`: `activiteiten_detail jsonb`.
- **RLS-regels:** lezen voor uitgenodigde huisgenoten/admin (en publiek voor iPad alleen-lezen waar nodig); schrijven voor aanwezigheid en prikker-antwoorden uitsluitend via `SECURITY DEFINER` RPC's die `sd_current_huisgenoot_id()` controleren; activiteitenbeheer alleen admin (behalve eenmalig omzetten vanuit eigen datumprikker via `sd_prikker_to_activiteit`).
- **Migratiebestand:** `supabase/migration_r01.sql` (additief en idempotent; wordt niet uitgevoerd op de echte database).

## Keuzes en aannames
- **Wachtwoord vergeten voor huisgenoot zonder e-mail te tonen:** nieuwe route `api/auth/reset-password.js` zoekt het e-mailadres server-side op via `sd_huisgenoot_accounts` (zelfde veilige aanpak als `api/auth/login.js`) en roept Supabase `/auth/v1/recover` aan met `redirect_to` van de huidige app-URL. In `public/js/api.js` zet ik `detectSessionInUrl: true` zodat herstel-links automatisch door de app worden opgepakt.
- **Turf-koppeling via nullable kolom `activiteit_id` op `sd_turven`:** simpeler en betrouwbaarder dan een aparte koppeltabel; bestaande voorraad-, undo- en maandafsluitingslogica blijft één geheel en ongedaan gemaakte turfs (`ongedaan_op IS NOT NULL`) worden automatisch uitgesloten.
- **Laatst geturfde activiteit onthouden:** op mobiel in `localStorage` per ingelogde `huisgenoot_id` (`sd_last_act_turf_<id>`), op iPad per toestel (`sd_last_act_turf_ipad`), altijd met `try/catch` en automatische controle op het 05:00-venster.
- **Meldingenkanaal:** eerst webpush via `_push-helper.js`; heeft een actieve huisgenoot geen push-abonnement maar wel een e-mailadres in `sd_huisgenoot_accounts`, dan stuurt `api/_notify-channel.js` dezelfde melding via `nodemailer` (`GMAIL_USER`).

## Wat ik niet kan doen
- `supabase/migration_r01.sql` uitvoeren op de echte database (mag niet volgens regel; doet Claude Code na controle).
- Supabase Redirect URLs toevoegen in het Supabase-dashboard (doet Josse zelf; lijst komt in het rapport).
- Livegang-stappen op productie / Vercel Cron aanzetten / echte mails naar huisgenoten sturen (doen Claude Code en Josse volgens lijst L1–L9).
