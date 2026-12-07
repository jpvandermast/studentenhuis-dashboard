# Rapport ronde 02: fixes, agenda voor iedereen, voorraad aan/uit, Anytimers en Bak-tijden

**Branch:** `r02-uitbreiding` (gepusht, niet gemerged) · **Status:** in uitvoering (gestart)

## Voortgangslogboek
- [x] Stap 0: Branch `r02-uitbreiding` aangemaakt, vóór-screenshots en productwissel-meting gemaakt, `docs/r02-3-plan.md` geschreven
- [x] Stap 1: Onderdeel 1 — Schermranden iPhone, biertje-icoon en productwissel (A1–A3, B1, C1–C5)
- [x] Stap 2: Onderdeel 2 — Voorraad aan of uit (D1–D7)
- [ ] Stap 3: Onderdeel 3 — Agenda voor iedereen, e-mailveld, fiscus Lars (E1–E6, E8, F1, G1–G2)
- [ ] Stap 4: Onderdeel 4 — Database en logica voor Anytimers en Bak-tijden (I, J, K, L7, M, Z1–Z2)
- [ ] Stap 5: Onderdeel 5 — Telefoon: Turven met drie keuzes, Anytimers en Bak-tijden (H1–H2, I, J, K, E1–E2)
- [ ] Stap 6: Onderdeel 6 — Huis-iPad (H3, L1–L8, E7)
- [ ] Stap 7: Onderdeel 7 — Admin op de MacBook (M1–M6)
- [ ] Stap 8: Onderdeel 8 — Afwerking, screenshots, Vercel-preview & README

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| A1–A3 | gedaan | `public/css/style.css`, `public/index.html`, `public/manifest.json`, `public/js/settings.js` | Browser 390×844 & 430×932 (met gesimuleerde safe-area top=59px, bottom=34px), iPad 1194×834 | Alleen voor `body.device-mobiel`; iPad en MacBook ongewijzigd |
| B1 | gedaan | `public/index.html`, `public/js/utils.js` | `grep -rn "M17 8h1a4" public/` (0 resultaten) + browser | Nieuw biertje-lijnicoon (`stroke-width="1.9"`, 24×24) op mobiel en iPad |
| C1–C5 | gedaan | `public/js/product-keuze.js`, `public/js/app.js`, `tests/r02-product-keuze.test.js` | `npm test` (26/26 groen) + browsermeting | Vóór: mobiel bleef na 78 ms op "+1 Bier turven"; na: 0,6 ms synchroon bijgewerkt |
| D1–D7 | gedaan | `supabase/migration_r02.sql`, `public/js/product-keuze.js`, `public/js/voorraad.js`, `public/js/offline.js`, `public/js/app.js`, `public/js/admin.js`, `public/js/macbook.js`, `public/js/api.js` | `tests/r02-voorraad-toggle.test.js` (30/30 groen) | Standaard uit (`sd_instellingen`); verbergt voorraad op alle apparaten; waarschuwing bij opnieuw aanzetten |
| E1–E8 | nog te doen | — | — | |
| F1 | nog te doen | — | — | |
| G1–G2 | nog te doen | — | — | |
| H1–H3 | nog te doen | — | — | |
| I1–I10 | nog te doen | — | — | |
| J1–J9 | nog te doen | — | — | |
| K1–K5 | nog te doen | — | — | |
| L1–L8 | nog te doen | — | — | |
| M1–M6 | nog te doen | — | — | |
| Z1–Z4 | nog te doen | — | — | |

## Keuzes die ik maakte
- *(wordt tijdens het bouwen aangevuld)*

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
