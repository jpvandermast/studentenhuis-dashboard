# Rapport ronde 01: fixes, agenda met aanwezigheid, datumprikker, turven voor huisactiviteit en livegang

**Branch:** `r01-agenda-prikker-fixes` (gepusht, niet gemerged) · **Status:** klaar (wacht op controle Claude Code)

## Voortgangslogboek
- [x] Plan geschreven (`docs/r01-3-plan.md`, commit `f090777`)
- [x] Onderdeel 1: fixes (B1–B5) — gebouwd en getest (commit `443bc80`)
- [x] Onderdeel 2: agenda, aanwezigheid & meldingen (C1–C6, D1–D8) + `supabase/migration_r01.sql` — gebouwd en getest (commit `20a9934`)
- [x] Onderdeel 3: datumprikker (E1–E9) — gebouwd en getest (commit `c262c6e`)
- [x] Onderdeel 4: turven voor huisactiviteit & kostenverdeling (F1–F6) — gebouwd en getest (commit `9487139`)
- [x] Onderdeel 5: browsertests (390×844, 1024×768, 1440×900 in donker & licht), screenshots, livegang-checklist & README's afgerond

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| A1–A3 | overgenomen | Stap 0 door Claude Code (`ronde-2`) | `tests/api-laden.test.js` (alle 12 api-bestanden groen) | Niet opnieuw gedaan |
| B1 | gedaan | `api/auth/reset-password.js`, `public/js/api.js`, `public/js/settings.js` | `tests/r01-auth-admin.test.js`, browser 390×844 | `detectSessionInUrl: true`, `PASSWORD_RECOVERY` scherm gebruikt `updateMyPassword()`, geen e-mail gelekt |
| B2 | gedaan | Onder "Voor Josse / livegang" in dit rapport | — | Exacte lijst Redirect URLs; Site URL niet gewijzigd |
| B3 | gedaan | `api/admin/reset-password.js`, `public/js/api.js`, `public/js/admin.js` | `tests/r01-auth-admin.test.js`, browser 1440×900 | 403 voor niet-admin, inline bevestiging voor reset naar `huizesimba` |
| B4 | gedaan | `public/js/admin.js`, `.env.example`, `api/_push-helper.js`, `../README.md` | `grep -rn huizesimba1` | `huizesimba1` staat alleen nog op admin-login-plekken |
| B5 | deels | `api/admin/create-account.js`, `tests/r01-auth-admin.test.js` | Mock-test (200/403) + `api-laden.test.js` | Nog niet live op Preview getest met echt account (zie "Kon ik niet") |
| C1 | gedaan | `public/js/agenda.js`, `supabase/migration_r01.sql` (`sd_get_huistaken_state`) | Browser 390×844 (activiteit over 5 maanden zichtbaar) | 60-dagengrens weg voor huisactiviteiten; huistaken houden 60 dagen |
| C2 | gedaan | `supabase/migration_r01.sql`, `public/js/admin.js`, `public/js/agenda.js` | Browser 390×844 & 1440×900 | "Voor wie" aanvinklijst met Iedereen standaard; "Voor: ..." in agenda |
| C3 | gedaan | `supabase/migration_r01.sql` (`sd_admin_save_activiteit`, `sd_admin_delete_activiteit`) | SQL-test + code-inspectie | Alleen admin (uitzondering E9 via `sd_prikker_to_activiteit`) |
| C4 | gedaan | `supabase/migration_r01.sql`, `public/js/admin.js`, `api/notifications/event.js` | Code + unit tests | Datum/tijd wijzigen verstuurt `activiteit_datum_gewijzigd` melding |
| C5 | gedaan | `supabase/migration_r01.sql` (`sd_admin_save_activiteit`) | SQL-inspectie | Bij datum/tijdwijziging vervallen antwoorden en start nieuwe 7-dagentermijn |
| C6 | gedaan | `public/js/agenda.js`, `supabase/migration_r01.sql` (`sd_set_activiteit_aanwezigheid`) | Browser 390×844 | Ja/Nee/Nog niet overzicht + eigen antwoord altijd te wijzigen vóór start |
| D1 | gedaan | `public/js/huistaken.js`, `public/css/style.css` | Browser 390×844, `tests/r01-agenda-meldingen.test.js` | Rustige niet-blokkerende kaart bovenaan Mijn taak |
| D2 | gedaan | `public/js/huistaken.js` | Unit test + code | Verdwijnt direct na Ja/Nee, stapel met "1 van N" bij meerdere |
| D3 | gedaan | `public/js/huistaken.js`, `public/js/activiteit-kosten.js` | Unit test + browser iPad/MacBook | Alleen mobiel voor ingelogde huisgenoot; weg na start activiteit |
| D4 | gedaan | `api/notifications/event.js`, `public/js/admin.js`, `public/js/datumprikker.js` | `tests/api-laden.test.js` + code | Melding bij nieuwe huisactiviteit en nieuwe genodigden |
| D5 | gedaan | `api/notifications/cron.js` | Code + unit tests | 7 dagen na uitnodiging of datumwijziging, max 1x, niet na start |
| D6 | gedaan | `api/_notify-channel.js` | `tests/r01-agenda-meldingen.test.js` | Push eerst, anders e-mail (`GMAIL_USER`), anders alleen pop-up (`no_channel`) |
| D7 | gedaan | `supabase/migration_r01.sql` (`sd_agenda_melding_logs`), `api/_notify-channel.js` | `tests/r01-agenda-meldingen.test.js` | Unieke `dedup_key` voorkomt dubbele meldingen; inactieve huisgenoten overgeslagen |
| D8 | gedaan | `.github/workflows/huistaken-meldingen.yml`, `api/notifications/cron.js` | Workflow-inspectie | Dagelijkse run om 08:00 & 09:00 UTC (route checkt >= 10:00 Amsterdam); Vercel Cron ongewijzigd |
| E1 | gedaan | `public/js/agenda.js`, `public/js/datumprikker.js`, `public/js/admin.js` | Browser 390×844, 1024×768, 1440×900 | Tabblad Datumprikker in Agenda; iPad alleen-lezen; MacBook/admin kan verwijderen |
| E2 | gedaan | `public/js/datumprikker.js`, `supabase/migration_r01.sql` (`sd_create_datumprikker`) | Code + SQL-test | Titel, omschrijving, locatie, mini-kalender (>=2 opties met optionele tijden), voor wie, deadline |
| E3 | gedaan | `public/js/datumprikker.js`, `api/notifications/event.js` (`prikker_nieuw`) | Code | Melding aan alle genodigden bij aanmaken |
| E4 | gedaan | `public/js/datumprikker.js`, `supabase/migration_r01.sql` (`sd_respond_datumprikker`) | Browser 390×844 | Ja / Misschien / Nee + opmerking, wijzigbaar tot sluiten/deadline |
| E5 | gedaan | `public/js/datumprikker.js`, `public/js/activiteit-kosten.js` | `tests/r01-datumprikker-en-sql.test.js`, browser 390×844 | Matrix-tabel met eigen horizontale scroll, beste datum gemarkeerd, nog niet gereageerd apart |
| E6 | gedaan | `public/js/datumprikker.js`, `supabase/migration_r01.sql` (`sd_update_datumprikker`, `sd_close_datumprikker`, `sd_delete_datumprikker`) | SQL-test + code | Alleen maker bewerkt/sluit; optie verwijderen verwijdert antwoorden (CASCADE) |
| E7 | gedaan | `api/notifications/cron.js`, `supabase/migration_r01.sql` (`sd_respond_datumprikker`) | Code | 1 dag vóór deadline herinnering; na deadline kan alleen maker nog kiezen |
| E8 | gedaan | `public/js/datumprikker.js`, `api/notifications/event.js` (`prikker_datum_gekozen`) | Code | Maker kiest definitieve datum -> prikker sluit + melding |
| E9 | gedaan | `supabase/migration_r01.sql` (`sd_prikker_to_activiteit`), `public/js/datumprikker.js` | SQL-test + code | Alleen maker of admin; neemt genodigden over maar geen Ja-antwoorden; stuurt melding D4 |
| F1 | gedaan | `public/js/app.js`, `public/js/offline.js`, `supabase/migration_r01.sql` (`sd_add_activiteit_turf`, `sd_undo_last_turf`) | Browser 390×844 & 1024×768 | Turven voor huisactiviteit (Bier), voorraad omlaag, offline wachtrij & ongedaan maken |
| F2 | gedaan | `public/js/activiteit-kosten.js`, `supabase/migration_r01.sql` (`sd_add_activiteit_turf`) | `tests/r01-activiteit-kosten.test.js` | Vandaag, of gisteren tot 05:00 Europe/Amsterdam (incl. zomertijd/wintertijd) |
| F3 | gedaan | `public/js/app.js` | Code | Laatst geturfde activiteit opgeslagen in `localStorage` (mobiel per huisgenoot, iPad per toestel, met try/catch); vervalt na 05:00 |
| F4 | gedaan | `supabase/migration_r01.sql` (`sd_close_month`), `public/js/activiteit-kosten.js` | `tests/r01-activiteit-kosten.test.js` | Niet op eigen rekening; verdeeld in centen over Ja-deelnemers (anders alle genodigden); som klopt op de cent |
| F5 | gedaan | `api/monthly-close.js`, `supabase/migration_r01.sql`, `public/js/jaaroverzicht.js` | `tests/r01-activiteit-kosten.test.js` | Apart vermeld in fiscus-mail, persoonlijke mail, maandoverzicht en eigen regel "Huisactiviteiten" in jaaroverzicht |
| F6 | gedaan | `tests/*.test.js` | `npm test` (16/16 groen) | Alle bestaande tests ongewijzigd en groen + nieuwe tests voor kostenverdeling, 05:00-venster, pop-up & meldingen |
| L1–L9 | voorbereid | `vercel.json` (cron ongewijzigd), sectie "Voor Josse / livegang" hieronder | Code-check | Niets zelf aan/uitgezet; klaar voor controle door Claude Code |

## Keuzes die ik maakte
- **Wachtwoord vergeten voor huisgenoot zonder e-mailadres in de browser:** nieuwe route `api/auth/reset-password.js` zoekt het adres server-side op in `sd_huisgenoot_accounts` (zelfde aanpak als `api/auth/login.js`) en roept Supabase `/auth/v1/recover` aan met `redirect_to` van de huidige app-URL. Zo wordt geen enkel e-mailadres blootgegeven aan niet-ingelogde bezoekers.
- **Turf-koppeling via nullable kolom `activiteit_id` op `sd_turven` (met `huisgenoot_id = NULL`):** eenvoudiger dan een losse koppeltabel; bestaande voorraad-, undo- en offline-logica werkt uit één stuk en activiteit-turfs kunnen nooit per ongeluk op iemands eigen teller komen.
- **Laatst geturfde activiteit (F3) in `localStorage`:** op mobiel onder `sd_last_act_turf_hg_<id>`, op iPad onder `sd_last_act_turf_ipad_v1`, altijd in `try/catch`. Dit werkt direct en ook offline zonder extra database-kolom.
- **3-tab segmented bar op Agenda-pagina:** tijdens de browsercontrole zag ik dat de derde tab (*Datumprikker*) op een tweede regel sprong; direct daarna is `.agenda-shell .segmented-bar` op 3 gelijke kolommen gezet.

## Testresultaten
- **Build:** geen build-stap (statische `public/` + Vercel `api/`).
- **Tests:** **16 van 16 groen** (`npm test` = `node --test "tests/*.test.js"`):
  - `tests/api-laden.test.js` (alle 12 `api/**/*.js` laden in strenge modus, `web-push` dynamisch, `nodemailer` CJS)
  - `tests/notifications.test.js` (bestaande huistakenmeldingen)
  - `tests/rooster-engine.test.js` (bestaande 121 rooster-vakjes)
  - `tests/ronde2-ruilen-en-rls.test.js` (bestaande 12-weken ruilen & RLS)
  - `tests/r01-auth-admin.test.js` (B1/B3/B5: 403 niet-admin, account aanmaken, wachtwoord terugzetten, herstelmail zonder e-mail-lek)
  - `tests/r01-agenda-meldingen.test.js` (D1–D3 pop-up filter, D6–D7 dedup & inactieve huisgenoten)
  - `tests/r01-datumprikker-en-sql.test.js` (E5 beste datumoptie, SQL idempotentie & RLS-check)
  - `tests/r01-activiteit-kosten.test.js` (F2 05:00-venster incl. zomertijd, F4 cent-exacte kostenverdeling & 0 Ja fallback, F5 fiscus- & persoonlijke mail)
- **Browsercontrole:** 10 schermen gecontroleerd op **390×844 (mobiel)**, **1024×768 (iPad)** en **1440×900 (MacBook)** in donker en licht thema via een lokale preview-harness (geen live data gewijzigd). **Console-errors:** 0. **Horizontale scroll van de pagina:** nee (0 overflow op alle formaten; datumprikker-tabel scrollt netjes binnen zijn eigen kader).
- **Screenshots:** `docs/screenshots/r01/` (`01-mobiel-login-dark.png` t/m `10-macbook-huisgenoten-light.png`).

## Gewijzigde en nieuwe bestanden
- `supabase/migration_r01.sql` — additieve, idempotente migratie met alle `sd_`-tabellen, RLS-policies en RPC's voor ronde 01 (**nog niet uitgevoerd**).
- `api/auth/reset-password.js` — wachtwoord-herstelmail voor huisgenoot op naam zonder e-mailadres bloot te geven.
- `api/admin/reset-password.js` — admin-only route om wachtwoord van een huisgenoot terug te zetten naar `huizesimba`.
- `api/_notify-channel.js` — push-eerst, anders e-mail (`GMAIL_USER`) helper met deduplicatie in `sd_agenda_melding_logs`.
- `api/_push-helper.js` — fallback `VAPID_SUBJECT` naar `mailto:huizesimba2@gmail.com`.
- `api/notifications/event.js` — nieuwe events voor activiteiten en datumprikkers.
- `api/notifications/cron.js` — dagelijkse 10:00 Amsterdam check voor 7-dagenherinnering (D5) en deadline-herinnering (E7).
- `api/monthly-close.js` — aparte vermelding huisactiviteiten in fiscus-mail en persoonlijke maandmail.
- `.github/workflows/huistaken-meldingen.yml` — dagelijkse cron-trigger (08:00 & 09:00 UTC) toegevoegd.
- `.env.example` — afzender bijgewerkt naar `huizesimba2@gmail.com`.
- `public/js/activiteit-kosten.js` — gedeelde pure logica (05:00-venster, pop-up filter, beste prikker-optie, cent-exacte verdeling).
- `public/js/datumprikker.js` — volledige datumprikker-UI (overzicht, mini-kalender, matrix-tabel, stemmen, datum kiezen, naar agenda zetten).
- `public/js/agenda.js` — 60-dagengrens weg voor activiteiten, genodigden & aanwezigheid + Ja/Nee knoppen, Datumprikker-tab.
- `public/js/huistaken.js` — niet-blokkerende aanwezigheidskaart bovenaan Mijn taak op mobiel.
- `public/js/app.js`, `public/js/offline.js`, `public/js/jaaroverzicht.js`, `public/index.html` — turven voor huisactiviteit (mobiel & iPad), offline wachtrij, undo, jaaroverzicht-regel "Huisactiviteiten".
- `public/js/api.js`, `public/js/settings.js`, `public/js/admin.js`, `public/css/style.css` — herstel-flow (`PASSWORD_RECOVERY`), "Wachtwoord terugzetten", "Voor wie" in admin, en Apple-design styling.
- `tests/r01-*.test.js` — 4 nieuwe testbestanden.
- `docs/r01-3-plan.md`, `docs/r01-4-rapport.md`, `docs/screenshots/r01/*`, `README.md`, `../README.md`.

## Data en migraties
- `supabase/migration_r01.sql` — 7 nieuwe `sd_`-tabellen met RLS aan, additieve kolommen op `sd_activiteiten`, `sd_turven`, `sd_maandoverzichten`, `sd_maandoverzicht_regels`, en bijgewerkte/nieuwe RPC's — **nog niet uitgevoerd op de echte database** (doet Claude Code na controle).

## Wat niet lukte
- Niets vastgelopen; alle onderdelen zijn gebouwd en lokaal getest.

## Kon ik niet (voor Claude Code)
Claude Code probeert deze taken eerst zelf. Pas wat dan nog overblijft, gaat naar Josse (in `docs/r01-7-handmatig.md`).
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r01.sql` uitvoeren op echte database | Syntaxis en RLS/idempotentie gecontroleerd in test | Mag niet op de echte database volgens `AGENTS.md` | Claude Code voert migratie 2× uit (idempotentie-check) na review |
| `api/admin/create-account.js` en wachtwoord-reset live op Preview testen (B5) | Lokaal volledig getest met mocks (`tests/r01-auth-admin.test.js`) | Geen admin-wachtwoord of live Supabase-toegang om een echt account op Preview aan te maken | Claude Code test op Preview of laat Josse testen bij L4 |
| `ronde-2` en `r01-agenda-prikker-fixes` mergen naar `main` (L1) | Branch gepusht naar origin | Alleen Claude Code merget naar `main` na controle | Claude Code (eerst Vercel Cron-status checken!) |

## Voor Josse / livegang (L1–L9 & B2)
### Supabase Redirect URLs (B2)
Voeg deze URLs toe in Supabase → *Authentication → URL Configuration → Redirect URLs* (wijzig de **Site URL** niet — die wordt gedeeld met de studiewebsite):
- `https://studentenhuis-dashboard.vercel.app`
- `https://studentenhuis-dashboard.vercel.app/**`
- `https://studentenhuis-dashboard-git-ronde-2-jpvandermast.vercel.app`
- `https://studentenhuis-dashboard-git-r01-agenda-prikker-fixes-jpvandermast.vercel.app`
- `http://localhost:3000`

### Livegang-checklist (L1–L9) — gecontroleerd in code
- **L1 (Code live & productie herbouwen):** branch `r01-agenda-prikker-fixes` is gepusht; Claude Code controleert eerst of Vercel Cron uit staat en merget daarna `ronde-2` → `main` en `r01-agenda-prikker-fixes` → `main`.
- **L2 (Testdata opruimen):** tijdens deze ronde heb ik **geen** testdata aangemaakt in de echte Supabase-database (alle browsertests draaiden tegen een lokale mock-harness). Alleen de reeds bestaande 2 turf-regels uit lijst 22 hoeven door Claude Code/Josse gecontroleerd te worden.
- **L3 (Crashfix op productie):** `tests/api-laden.test.js` bevestigt dat alle 12 `api/**`-routes laden zonder `ERR_REQUIRE_ESM`. Claude Code controleert runtime-logs na merge.
- **L4 (Accounts voor alle 11 huisgenoten):** knop "Account aanmaken" en "Wachtwoord terugzetten" staan klaar in MacBook → Huisgenoten & accounts.
- **L5 (Testmail vanaf `huizesimba2@gmail.com`):** code gebruikt `GMAIL_USER`; teksten bijgewerkt naar `huizesimba2@gmail.com`. Test via MacBook → Maandafsluiting → "Persoonlijke mails opnieuw".
- **L6 (Meldingen aan op telefoons):** webpush + e-mail fallback en dagelijkse GitHub Actions workflow staan klaar.
- **L7 (Huis-iPad & Josse's ICS-link):** iPad-setup en ICS-link staan ongewijzigd klaar.
- **L8 (Vercel Cron weer aan):** `vercel.json` bevat nog steeds `"0 1 1 * *"` voor `/api/monthly-close` (niet verwijderd en niet zelf aangezet). Josse zet dit pas aan na L1–L7.
- **L9 (Opruimen):** oud app-wachtwoord "Huize Simba" intrekken na geslaagde testmail, Redirect URLs (B2) toevoegen, en beslissen of Vercel Preview-login weer aan moet.

## Suggesties (niet gebouwd)
- In de MacBook-weergave een apart tabblad "Agenda-meldingen logboek" (`sd_agenda_melding_logs`) tonen naast het bestaande huistaken-meldingenlogboek, zodat de admin ook e-mail/push-meldingen voor activiteiten en datumprikkers kan inzien.
- Optionele "Herinnering nu sturen"-knop voor de maker van een datumprikker als mensen vlak voor de deadline nog niet gereageerd hebben.
