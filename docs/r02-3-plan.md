# Plan ronde 02: fixes, agenda voor iedereen, voorraad aan/uit, Anytimers en Bak-tijden

*Branch: `r02-uitbreiding` · Uitvoering: in één keer*

## Wat ik heb gelezen
- `AGENTS.md`, `docs/r02-1-eisen.md` (de maatstaf) en `docs/r02-2-opdracht-antigravity.md`.
- `docs/r01-4-rapport.md`, `docs/r01-5-review.md` en `docs/bronnen/anytimers-whiteboard.jpg`.
- `public/index.html`, `public/manifest.json`, `public/sw.js`, `public/css/style.css` en `public/js/*.js` (`app.js`, `api.js`, `admin.js`, `agenda.js`, `voorraad.js`, `offline.js`, `settings.js`, `utils.js`, `macbook.js`, `activiteit-kosten.js`).
- `api/monthly-close.js`, `api/notifications/event.js`, `api/notifications/cron.js`, `api/agenda/[token].js`.
- `supabase/schema.sql`, `supabase/migration_r01.sql` en de bestaande 23 tests in `tests/*.test.js`.

## Aanpak in gewone taal
Ik bouw ronde 02 in 8 vaste onderdelen op branch `r02-uitbreiding` vanaf `main`. Eerst los ik de drie ergernissen op (iPhone-schermranden, het biertje-icoon en het direct wisselen van product). Daarna zet ik in één achterwaarts compatibele migratie (`supabase/migration_r02.sql`) de database klaar voor "Voorraad aan/uit", activiteiten door huisgenoten, Anytimers en Bak-tijden. De rekenregels komen in losse, testbare JS-bestanden (`product-keuze.js`, `bak-tijden-logica.js`, `anytimers-logica.js`) met Node-tests. Daarna bouw ik de schermen voor telefoon, huis-iPad en MacBook-admin en controleer ik alles in een echte browser (telefoon, iPad staand/liggend, MacBook).

## Stappen
| # | Stap | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 0 | Branch, vóór-screenshots & plan | A3, C2 | `docs/r02-3-plan.md`, `docs/r02-4-rapport.md` | Meting vóór + `npm test` |
| 1 | Schermranden, biertje-icoon, productwissel | A1–A3, B1, C1–C5 | `style.css`, `index.html`, `manifest.json`, `settings.js`, `utils.js`, `product-keuze.js`, `app.js` | `npm test` + browser 390×844, 430×932, iPad |
| 2 | Voorraad aan of uit | D1–D7 | `migration_r02.sql`, `api.js`, `voorraad.js`, `offline.js`, `app.js`, `admin.js`, `macbook.js` | `npm test` + SQL/JS tests |
| 3 | Agenda voor iedereen, e-mailveld, fiscus Lars | E1–E6, E8, F1, G1–G2 | `migration_r02.sql`, `api.js`, `agenda.js`, `activiteit-kosten.js`, `admin.js`, `event.js`, `monthly-close.js`, `.env.example` | `npm test` + grep sophie + browser |
| 4 | Database & logica Anytimers en Bak-tijden | I, J, K, L7, M, Z1–Z2 | `migration_r02.sql`, `api.js`, `bak-tijden-logica.js`, `anytimers-logica.js` | `npm test` (unit + SQL-checks) |
| 5 | Telefoon: 3 keuzes, Anytimers & Bak-tijden | H1–H2, I1–I10, J1–J9, K1–K5 | `app.js`, `anytimers.js`, `bak-tijden.js`, `style.css`, `index.html`, `sw.js` | `npm test` + browser 390×844, 430×932 |
| 6 | Huis-iPad: 3 keuzes, whiteboard, cijferblok, agenda | H3, L1–L8, E7 | `index.html`, `app.js`, `anytimers.js`, `bak-tijden.js`, `agenda.js`, `style.css` | `npm test` + browser 1194×834, 1024×768, 834×1194 |
| 7 | MacBook-admin: Anytimers & Bak-tijden | M1–M6 | `macbook.js`, `admin.js`, `style.css` | `npm test` + browser 1440×900 |
| 8 | Afwerking, eindcontrole, rapport & README | A–Z | `docs/screenshots/r02/*`, `docs/r02-4-rapport.md`, `README.md` | Alle formaten + Preview check |

## Data (Supabase)
- Nieuwe tabellen (prefix `sd_`, RLS aan): `sd_instellingen`, `sd_anytimers`, `sd_anytimer_correcties`, `sd_bak_soorten`, `sd_bak_tijden`.
- Uitbreiding bestaande tabel: `sd_activiteiten` (kolom `bron`, naast bestaande `gemaakt_door_id`).
- Bestaande RPC's blijven achterwaarts compatibel (`sd_get_dashboard_state`, `sd_add_turf`, `sd_add_activiteit_turf`, `sd_undo_last_turf`, `sd_admin_undo_turf`, `sd_admin_correctie_turf`, `sd_admin_set_huisgenoot_email`).
- Nieuwe telefoon/admin RPC's (met auth- en admin-check) én iPad RPC's zonder login (`bron = 'ipad'`).
- Migratiebestand: `supabase/migration_r02.sql` (additief, idempotent; **niet** uitgevoerd op de echte database).

## Keuzes en aannames
- **Fiscus (G1):** In `r02-1-eisen.md` (maatstaf) staat onder G1 dat `grep -i sophie` in `public/` en `api/` alleen de vaste ruil in het rooster mag opleveren. Daarom pas ik naast `admin.js` ook `api/monthly-close.js` aan (`Hoi Lars,` en geen hardcoded `sophieck2003@gmail.com` fallback meer, want het echte adres komt uit `MAIL_TO` in Vercel).
- **Records afleiden:** Ik bereken podia en record-feed op basis van de actieve tijden in `sd_bak_tijden` via pure JS (`bak-tijden-logica.js`), zodat verwijderen van een record-tijd altijd direct het oude record en podium herstelt (K4) en gelijk getest wordt in Node.
- **Vervangen van theekopje:** Ik vervang alle plekken van het oude kopje-icoon in `public/index.html` door één nieuw biertje-lijnicoon (`stroke-width="1.9"`).

## Wat ik niet kan doen
- `supabase/migration_r02.sql` uitvoeren op de echte database (doet Claude Code na controle).
- Live e-mails/pushmeldingen versturen of echte accounts testen op Vercel (alle lokale browsertests draaien op een mock-harness).
- `MAIL_TO` of andere Vercel Environment Variables wijzigen.
- Mergen naar `main` (eerst preview-goedkeuring door Josse).
