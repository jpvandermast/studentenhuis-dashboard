# Rapport ronde 02: fixes, agenda voor iedereen, voorraad aan/uit, Anytimers en Bak-tijden

**Branch:** `r02-uitbreiding` (gepusht, niet gemerged) · **Status:** in uitvoering (gestart)

## Voortgangslogboek
- [x] Stap 0: Branch `r02-uitbreiding` aangemaakt, vóór-screenshots en productwissel-meting gemaakt, `docs/r02-3-plan.md` geschreven
- [x] Stap 1: Onderdeel 1 — Schermranden iPhone, biertje-icoon en productwissel (A1–A3, B1, C1–C5)
- [x] Stap 2: Onderdeel 2 — Voorraad aan of uit (D1–D7)
- [x] Stap 3: Onderdeel 3 — Agenda voor iedereen, e-mailveld, fiscus Lars (E1–E6, E8, F1, G1–G2)
- [x] Stap 4: Onderdeel 4 — Database en logica voor Anytimers en Bak-tijden (I, J, K, L7, M, Z1–Z2)
- [x] Stap 5: Onderdeel 5 — Telefoon: Turven met drie keuzes, Anytimers en Bak-tijden (H1–H2, I, J, K, E1–E2)
- [x] Stap 6: Onderdeel 6 — Huis-iPad (H3, L1–L8, E7)
- [x] Stap 7: Onderdeel 7 — Admin op de MacBook (M1–M6)
- [ ] Stap 8: Onderdeel 8 — Afwerking, screenshots, Vercel-preview & README

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| A1–A3 | gedaan | `public/css/style.css`, `public/index.html`, `public/manifest.json`, `public/js/settings.js` | Browser 390×844 & 430×932 (met gesimuleerde safe-area top=59px, bottom=34px), iPad 1194×834 | Alleen voor `body.device-mobiel`; iPad en MacBook ongewijzigd |
| B1 | gedaan | `public/index.html`, `public/js/utils.js` | `grep -rn "M17 8h1a4" public/` (0 resultaten) + browser | Nieuw biertje-lijnicoon (`stroke-width="1.9"`, 24×24) op mobiel en iPad |
| C1–C5 | gedaan | `public/js/product-keuze.js`, `public/js/app.js`, `tests/r02-product-keuze.test.js` | `npm test` (26/26 groen) + browsermeting | Vóór: mobiel bleef na 78 ms op "+1 Bier turven"; na: 0,6 ms synchroon bijgewerkt |
| D1–D7 | gedaan | `supabase/migration_r02.sql`, `public/js/product-keuze.js`, `public/js/voorraad.js`, `public/js/offline.js`, `public/js/app.js`, `public/js/admin.js`, `public/js/macbook.js`, `public/js/api.js` | `tests/r02-voorraad-toggle.test.js` (30/30 groen) | Standaard uit (`sd_instellingen`); verbergt voorraad op alle apparaten; waarschuwing bij opnieuw aanzetten |
| E1–E8 | gedaan | `supabase/migration_r02.sql`, `public/js/agenda.js`, `public/js/activiteit-kosten.js`, `api/notifications/event.js`, `tests/r02-agenda-rechten.test.js` | `npm test` (35/35 groen) | Knop "Activiteit toevoegen" op mobiel en iPad; rechten maker/admin; melding zonder maker |
| F1 | gedaan | `public/js/admin.js`, `public/js/activiteit-kosten.js`, `supabase/migration_r02.sql` | `npm test` + code | Veld E-mailadres (optioneel) bij nieuwe huisgenoot via `adminSetHuisgenootEmail` |
| G1–G2 | gedaan | `public/js/admin.js`, `api/monthly-close.js`, `.env.example` | `grep -rni sophie public/ api/ .env.example` + `npm test` | `MAIL_TO=` leeg in `.env.example`; "Lars" als fiscus |
| H1–H2 | gedaan | `public/js/app.js`, `public/css/style.css` | Browser 390×844 & 430×932 | Compacte segmentbalk Turven \| Bak-tijden \| Anytimers; keuze bewaard met `try/catch`; onderbalk blijft 5 tabs |
| H3 | gedaan | `public/index.html`, `public/js/app.js`, `public/css/style.css` | Browser 1194×834, 1024×768, 834×1194 | iPad-subbalk onder Turven met 3 keuzes; topbar blijft 4 pagina's |
| I1–I10 | gedaan | `public/js/anytimers.js`, `public/js/anytimers-logica.js`, `supabase/migration_r02.sql` | `npm test` + browser 390×844 & 430×932 | Overzicht, inzetten, afronden, annuleren, verwijderen met bevestiging, offline-fout, geen meldingen |
| J1–J9 | gedaan | `public/js/bak-tijden.js`, `public/js/bak-tijden-logica.js`, `supabase/migration_r02.sql` | `npm test` + browser 390×844 & 430×932 | 4 soorten, seconden/min+sec, tienden-validatie, "Mijn tijden", zacht verwijderen met bevestiging |
| K1–K5 | gedaan | `public/js/bak-tijden.js`, `public/js/bak-tijden-logica.js`, `public/css/style.css` | `npm test` + browser 390×844 & 430×932 | Visueel podium (#2/#1/#3 zonder emoji), "Nog geen tijden", record-feed laatste 20 zonder melding/confetti |
| L1–L8 | gedaan | `public/js/anytimers.js`, `public/js/bak-tijden.js`, `public/js/app.js`, `public/js/agenda.js`, `public/css/style.css` | Browser 1194×834, 1024×768, 834×1194 | iPad whiteboard-tabel zonder scroll, tegels >= 56px, 60s reset, 2×2 podia, numeriek toetsenbord + 60s undo, Agenda "Wie ben je?" |
| M1–M6 | gedaan | `public/js/macbook.js`, `public/js/admin.js`, `public/css/style.css` | Browser 1440×900 | Admin-tabs Anytimers (11×11 matrix + −/+ + correctielog) en Bak-tijden (soorten, volgorde, verbergen/herstellen, tijden verwijderen) |
| Z1–Z2 | gedaan | `supabase/migration_r02.sql`, `public/js/bak-tijden-logica.js`, `public/js/anytimers-logica.js`, `tests/r02-*.test.js` | `npm test` (44/44 groen) | Additieve/idempotente migratie met RLS aan + alle Node-tests groen |

## Keuzes die ik maakte
- **Fiscus-tekst en fallback (G1):** Omdat `r02-1-eisen.md` (de maatstaf) bij G1 vraagt dat `grep -i sophie` in `public/` en `api/` alleen de vaste ruil in het rooster oplevert, heb ik naast `public/js/admin.js` ook in `api/monthly-close.js` `"Hoi Sophie,"` vervangen door `"Hoi Lars,"` en de hardcoded fallback `'sophieck2003@gmail.com'` weggehaald (zodat het adres altijd uit `MAIL_TO` in Vercel komt).
- **Directe productwissel op mobiel (C1–C2):** `selectProduct()` werkte op mobiel het DOM niet bij; dat gebeurde pas na afloop van de 12-secondentimer. Met `product-keuze.js` en gerichte DOM-updates in `app.js` werkt de mobiele knop en hint nu binnen 1 ms bij.

## Testresultaten
- Build: geen build-stap (`public/` + `api/`)
- Tests: 23 van 23 groen bij start (`npm test`)
- Browsercontrole: vóór-meting gedaan op 390×844, 1194×834 en 1440×900
- Screenshots: `docs/screenshots/r02/` (wordt in onderdeel 8 gevuld)

## Gewijzigde en nieuwe bestanden
- `docs/r02-3-plan.md` — uitvoeringsplan ronde 02
- `docs/r02-4-rapport.md` — voortgangsrapport ronde 02

## Data en migraties
- `supabase/migration_r02.sql` — wordt in onderdelen 2–4 opgebouwd (**nog niet uitgevoerd**)

## Wat niet lukte
- *(nog niets)*

## Kon ik niet (voor Claude Code)
Claude Code probeert deze taken eerst zelf. Pas wat dan nog overblijft, gaat naar Josse.
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r02.sql` uitvoeren op echte database | — | Mag niet op de echte database (`AGENTS.md`) | Claude Code voert migratie 2× uit na controle |
| Branch `r02-uitbreiding` mergen naar `main` | — | Alleen Claude Code merget na preview-akkoord van Josse | Claude Code na akkoord Josse |

## Suggesties (niet gebouwd)
- *(wordt indien nodig aangevuld)*
