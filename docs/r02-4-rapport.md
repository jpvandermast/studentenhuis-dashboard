# Rapport ronde 02: fixes, agenda voor iedereen, voorraad aan/uit, Anytimers en Bak-tijden

**Branch:** `r02-uitbreiding` (gepusht, niet gemerged) · **Status:** klaar voor controle door Claude Code

## Voortgangslogboek
- [x] Stap 0: Branch `r02-uitbreiding` aangemaakt, vóór-screenshots en productwissel-meting gemaakt, `docs/r02-3-plan.md` geschreven
- [x] Stap 1: Onderdeel 1 — Schermranden iPhone, biertje-icoon en productwissel (A1–A3, B1, C1–C5)
- [x] Stap 2: Onderdeel 2 — Voorraad aan of uit (D1–D7)
- [x] Stap 3: Onderdeel 3 — Agenda voor iedereen, e-mailveld, fiscus Lars (E1–E6, E8, F1, G1–G2)
- [x] Stap 4: Onderdeel 4 — Database en logica voor Anytimers en Bak-tijden (I, J, K, L7, M, Z1–Z2)
- [x] Stap 5: Onderdeel 5 — Telefoon: Turven met drie keuzes, Anytimers en Bak-tijden (H1–H2, I, J, K, E1–E2)
- [x] Stap 6: Onderdeel 6 — Huis-iPad (H3, L1–L8, E7)
- [x] Stap 7: Onderdeel 7 — Admin op de MacBook (M1–M6)
- [x] Stap 8: Onderdeel 8 — Afwerking, screenshots, Vercel-preview & README

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| A1–A3 | gedaan | `public/css/style.css`, `public/index.html`, `public/manifest.json`, `public/js/settings.js` | Browser 390×844 & 430×932 (met gesimuleerde safe-area top=59px, bottom=34px), iPad 1194×834 | Alleen voor `body.device-mobiel`; iPad en MacBook ongewijzigd |
| B1 | gedaan | `public/index.html`, `public/js/utils.js` | `grep -rn "M17 8h1a4" public/` (0 resultaten) + browser | Nieuw biertje-lijnicoon (`stroke-width="1.9"`, 24×24) op mobiel en iPad |
| C1–C5 | gedaan | `public/js/product-keuze.js`, `public/js/app.js`, `tests/r02-product-keuze.test.js` | `npm test` + browsermeting | Vóór: mobiel bleef na 78 ms op `+1 Bier turven`; na: 0,6 ms synchroon bijgewerkt |
| D1–D7 | gedaan | `supabase/migration_r02.sql`, `public/js/product-keuze.js`, `public/js/voorraad.js`, `public/js/offline.js`, `public/js/app.js`, `public/js/admin.js`, `public/js/macbook.js`, `public/js/api.js` | `tests/r02-voorraad-toggle.test.js` + browser | Standaard uit (`sd_instellingen`); verbergt voorraad op alle apparaten; waarschuwing bij opnieuw aanzetten |
| E1–E8 | gedaan | `supabase/migration_r02.sql`, `public/js/agenda.js`, `public/js/activiteit-kosten.js`, `api/notifications/event.js`, `tests/r02-agenda-rechten.test.js` | `npm test` + browser mobiel & iPad | Knop "Activiteit toevoegen" op mobiel en iPad; rechten maker/admin; melding zonder maker |
| F1 | gedaan | `public/js/admin.js`, `public/js/activiteit-kosten.js`, `supabase/migration_r02.sql` | `npm test` + browser 1440×900 | Veld E-mailadres (optioneel) bij nieuwe huisgenoot via `sd_admin_set_huisgenoot_email` |
| G1–G2 | gedaan | `public/js/admin.js`, `api/monthly-close.js`, `.env.example` | `grep -rni sophie public/ api/ .env.example` + `npm test` | `MAIL_TO=` leeg in `.env.example`; "Lars" als fiscus |
| H1–H2 | gedaan | `public/js/app.js`, `public/css/style.css` | Browser 390×844 & 430×932 | Compacte segmentbalk Turven \| Bak-tijden \| Anytimers; keuze bewaard met `try/catch`; onderbalk blijft 5 tabs |
| H3 | gedaan | `public/index.html`, `public/js/app.js`, `public/css/style.css` | Browser 1194×834, 1024×768, 834×1194 | iPad-subbalk onder Turven met 3 keuzes; topbar blijft 4 pagina's |
| I1–I10 | gedaan | `public/js/anytimers.js`, `public/js/anytimers-logica.js`, `supabase/migration_r02.sql` | `npm test` + browser 390×844 & 430×932 | Overzicht, inzetten, afronden, annuleren, verwijderen met bevestiging, offline-fout, geen meldingen |
| J1–J9 | gedaan | `public/js/bak-tijden.js`, `public/js/bak-tijden-logica.js`, `supabase/migration_r02.sql` | `npm test` + browser 390×844 & 430×932 | 4 soorten, seconden/min+sec, tienden-validatie, "Mijn tijden", zacht verwijderen met bevestiging |
| K1–K5 | gedaan | `public/js/bak-tijden.js`, `public/js/bak-tijden-logica.js`, `public/css/style.css` | `npm test` + browser 390×844 & 430×932 | Visueel podium (#2/#1/#3 zonder emoji), "Nog geen tijden", record-feed laatste 20 zonder melding/confetti |
| L1–L8 | gedaan | `public/js/anytimers.js`, `public/js/bak-tijden.js`, `public/js/app.js`, `public/js/agenda.js`, `public/css/style.css` | Browser 1194×834, 1024×768, 834×1194 | iPad whiteboard-tabel zonder scroll (`wbScrollW === wbClientW`), tegels 60px, 60s reset, 2×2 podia, numeriek toetsenbord + 60s undo, Agenda "Wie ben je?" |
| M1–M6 | gedaan | `public/js/macbook.js`, `public/js/admin.js`, `public/css/style.css` | Browser 1440×900 | Admin-tabs Anytimers (11×11 matrix + −/+ + correctielog) en Bak-tijden (soorten, volgorde, verbergen/herstellen, tijden verwijderen) |
| Z1–Z2 | gedaan | `supabase/migration_r02.sql`, `public/js/bak-tijden-logica.js`, `public/js/anytimers-logica.js`, `tests/r02-*.test.js` | `npm test` (44/44 groen) | Additieve/idempotente migratie met RLS aan + alle Node-tests groen |
| Z3 | gedaan | `docs/screenshots/r02/*.png`, `public/css/style.css` | Visuele controle van alle schermen (licht + donker) | 10 screenshots opgeslagen; licht-modus contrast voor `.btn-danger` verbeterd na visuele inspectie |
| Z4 | deels (preview read-only) | `docs/r02-4-rapport.md`, `README.md` | Read-only check op `https://studentenhuis-dashboard-git-r02-uitbreiding-jpvandermast.vercel.app/` | Preview laadt met HTTP 200 en 0 console-errors; ingelogd testen volgt na SQL-migratie door Claude Code |

## Keuzes die ik maakte
- **Fiscus-tekst en fallback (G1):** Omdat `r02-1-eisen.md` (de maatstaf) bij G1 vraagt dat `grep -i sophie` in `public/` en `api/` alleen de vaste ruil in het rooster oplevert, heb ik naast `public/js/admin.js` ook in `api/monthly-close.js` `"Hoi Sophie,"` vervangen door `"Hoi Lars,"` en de hardcoded fallback `'sophieck2003@gmail.com'` weggehaald (zodat het adres altijd uit `MAIL_TO` in Vercel komt).
- **Directe productwissel op mobiel (C1–C2):** `selectProduct()` werkte op mobiel het DOM niet bij; dat gebeurde pas na afloop van de 12-secondentimer. Met `product-keuze.js` en gerichte DOM-updates in `app.js` werkt de mobiele knop en hint nu binnen 1 ms bij.
- **Contrast `.btn-danger` in lichte modus:** Bij het nalopen van screenshot `10-macbook-baktijden-1440x900-light.png` bleek `#F6A8A6` op lichte knoppen slecht leesbaar. Een `html[data-theme="light"] .btn-danger` regel met `#991B1B` lost dit op voor de lichte weergave.

## Testresultaten
- **Build:** geen build-stap (statische `public/` + CommonJS `api/`)
- **Tests (`npm test`):** 44 van 44 groen (`tests/r02-product-keuze.test.js`, `tests/r02-voorraad-toggle.test.js`, `tests/r02-agenda-rechten.test.js`, `tests/r02-anytimers.test.js`, `tests/r02-bak-tijden.test.js`, `tests/r02-sql-migratie.test.js` + alle bestaande suites)
- **Productwissel-meting (C1–C2):**
  - Vóór: `{"elapsedCheckMs":78,"beforeBtnText":"+1 Bier turven","afterBtnText":"+1 Bier turven"}` (mobiele knop bleef hangen op vorig product tot 12s-reset)
  - Na: `syncMs: 0.6`, knop direct `+1 Apple Bandit turven` + reset naar standaard na 12.000 ms
- **Grep-controles:**
  - `grep -rn "M17 8h1a4" public/`: geen resultaten
  - `grep -rni "sophie" public/ api/ .env.example`: alleen rooster/vaste ruil in `public/js/huistaken.js` en `public/js/admin.js`
- **Browsercontrole (Chrome / Playwright, met lokale Supabase-mock):**
  - 390×844 donker (incl. gesimuleerde `--sd-safe-top: 59px; --sd-safe-bottom: 34px`): `sw=390`, `navBottom=844`, 5 onderbalk-tabs, 0 console-errors
  - 430×932 licht (Agenda modal): `sw=430`, 0 console-errors
  - 1194×834 donker (iPad Turven + Bak-tijden invoer/60s-undo): `sw=1194`, 4 topbar-tabs, 3 subtabs, 0 console-errors
  - 1024×768 donker (iPad Anytimers whiteboard + Wie ben je?): `sw=1024`, `wbScrollW=488 === wbClientW=488`, tegelhoogte 60 px, 0 console-errors
  - 834×1194 staand donker (iPad Bak-tijden 2×2 podia + feed): `sw=834`, 4 podia, 0 console-errors
  - 1440×900 donker & licht (MacBook Admin Anytimers & Bak-tijden): `sw=1440`, 11×11 matrix, soorten + tijden + filter, 0 console-errors
- **Vercel-preview (read-only):** `https://studentenhuis-dashboard-git-r02-uitbreiding-jpvandermast.vercel.app/` gaf HTTP 200, inlogscherm zichtbaar, `sw=390 === iw=390`, 0 console-/page-errors.
- **Screenshots (`docs/screenshots/r02/`):**
  - `01-mobiel-turven-dark.png`
  - `02-mobiel-baktijden-dark.png`
  - `03-mobiel-anytimers-dark.png`
  - `04-mobiel-agenda-toevoegen-light.png`
  - `05-ipad-turven-1194x834-dark.png`
  - `06-ipad-anytimers-1024x768-dark.png`
  - `07-ipad-baktijden-834x1194-dark.png`
  - `08-ipad-baktijden-invoer-1194x834-dark.png`
  - `09-macbook-anytimers-1440x900-dark.png`
  - `10-macbook-baktijden-1440x900-light.png`

## Gewijzigde en nieuwe bestanden
- `.env.example`, `README.md`
- `api/monthly-close.js`, `api/notifications/event.js`
- `public/index.html`, `public/manifest.json`, `public/sw.js`, `public/css/style.css`
- `public/js/activiteit-kosten.js`, `public/js/admin.js`, `public/js/agenda.js`, `public/js/anytimers-logica.js`, `public/js/anytimers.js`, `public/js/api.js`, `public/js/app.js`, `public/js/bak-tijden-logica.js`, `public/js/bak-tijden.js`, `public/js/macbook.js`, `public/js/offline.js`, `public/js/product-keuze.js`, `public/js/settings.js`, `public/js/utils.js`, `public/js/voorraad.js`
- `supabase/migration_r02.sql`
- `tests/r02-agenda-rechten.test.js`, `tests/r02-anytimers.test.js`, `tests/r02-bak-tijden.test.js`, `tests/r02-product-keuze.test.js`, `tests/r02-sql-migratie.test.js`, `tests/r02-voorraad-toggle.test.js`
- `docs/r02-3-plan.md`, `docs/r02-4-rapport.md`, `docs/screenshots/r02/*.png`

## Data en migraties
- `supabase/migration_r02.sql` is volledig additief en idempotent, gebruikt uitsluitend het `sd_`-prefix en zet RLS aan op alle nieuwe tabellen (`sd_instellingen`, `sd_anytimers`, `sd_anytimer_correcties`, `sd_bak_soorten`, `sd_bak_tijden`). **Nog niet uitgevoerd op de echte database.**

## Wat niet lukte
- Niets in code of lokale testen; alles uit onderdelen 1 t/m 8 kon lokaal gebouwd en geverifieerd worden.

## Kon ik niet (voor Claude Code)
Claude Code probeert deze taken eerst zelf. Pas wat dan nog overblijft, gaat naar Josse.
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r02.sql` uitvoeren op echte database | Alleen structuur & idempotentie getest (`tests/r02-sql-migratie.test.js`) | Mag niet op de echte database (`AGENTS.md`) | Claude Code voert `supabase/migration_r02.sql` 2× uit na controle |
| Ingelogde eindcontrole op Vercel-preview | Read-only check op preview-URL gedaan (HTTP 200, 0 errors op inlogscherm) | Nieuwe RPCs en ingelogd gedrag vergen eerst uitgevoerde SQL-migratie en echte sessie | Claude Code test preview ingelogd na uitvoeren SQL-migratie |
| `MAIL_TO` in Vercel controleren / echte testmail sturen | `.env.example` geleegd (`MAIL_TO=`) en fiscus-teksten op Lars gezet | Mag geen echte meldingen/mails sturen en geen Vercel-env wijzigen (`AGENTS.md`) | Claude Code controleert `MAIL_TO` in Vercel op e-mail van Lars |
| Branch `r02-uitbreiding` mergen naar `main` | Alles gepusht op `r02-uitbreiding` | Alleen Claude Code merget na preview-akkoord van Josse | Claude Code merget na akkoord van Josse op preview |

## Suggesties (niet gebouwd)
- Filter of zoekbalk op huisgenoot in de bak-tijden record-feed zodra de lijst langer wordt.
- CSV-export of maandoverzicht van `sd_anytimer_correcties` in MacBook Admin als er vaker discussie is over whiteboard-standen.
- Direct een standaard "Bak-tijd per persoon"-kaart met persoonlijke PR's naast het podium (bewust niet gebouwd omdat het niet in de r02-eisen stond).
