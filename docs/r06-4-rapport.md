# Rapport ronde 06: nieuw ontwerp (Huize Simba)

**Branch:** r06-nieuw-ontwerp (in aanbouw, niet gemerged) · **Laatste commit:** wordt bijgewerkt · **Status:** Fase 2 & 3 klaar, bezig met Fase 4

## Voortgangslogboek
- [x] Fase 0: Branch `r06-nieuw-ontwerp` vanaf `origin/main`, doc-commit, `docs/r06-3-plan.md` en startrapport (`3fb86e3`, `cfe63ee`)
- [x] Fase 1: Designsysteem, iconen, migraties, logica, `api.js`/`event.js`, mock-server & tests (`cf19436`, 101/101 groen)
- [x] Fase 2: Telefoon (5 tabs, Vandaag + pop-ups, Turven/Bak tijden/Anytimers, Taken/Rooster/Ruilen, Agenda/Prikkers, Meer, Inloggen)
- [x] Fase 3: Huis-iPad (6 rails, Turven beginscherm, Bak tijden cijferblok, Anytimers whiteboard, Taken kaarten, Agenda maandkalender, Wie ben je?, inactiviteit, auto-donker 20:00–08:00)
- [ ] Fase 4: MacBook beheer (tabellen, zijpaneel, Overzicht, G4-pariteit)
- [ ] Fase 5: Eindcontrole, browsertests, screenshots & documentatie

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| A1 | nog niet begonnen | — | — | |
| A2 | nog niet begonnen | — | — | |
| A3 | nog niet begonnen | — | — | |
| A4 | nog niet begonnen | — | — | |
| A5 | nog niet begonnen | — | — | |
| B1 | nog niet begonnen | — | — | |
| B2 | nog niet begonnen | — | — | |
| B3 | nog niet begonnen | — | — | |
| B4 | nog niet begonnen | — | — | |
| B5 | nog niet begonnen | — | — | |
| C1 | nog niet begonnen | — | — | |
| C2 | nog niet begonnen | — | — | |
| C3 | nog niet begonnen | — | — | |
| C4 | nog niet begonnen | — | — | |
| C5 | nog niet begonnen | — | — | |
| C6 | nog niet begonnen | — | — | |
| D1 | nog niet begonnen | — | — | |
| D2 | nog niet begonnen | — | — | |
| D3 | nog niet begonnen | — | — | |
| D4 | nog niet begonnen | — | — | |
| D5 | nog niet begonnen | — | — | |
| D6 | nog niet begonnen | — | — | |
| D7 | nog niet begonnen | — | — | |
| D8 | nog niet begonnen | — | — | |
| E1 | nog niet begonnen | — | — | |
| E2 | nog niet begonnen | — | — | |
| E3 | nog niet begonnen | — | — | |
| E4 | nog niet begonnen | — | — | |
| F1 | nog niet begonnen | — | — | |
| F2 | nog niet begonnen | — | — | |
| F3 | nog niet begonnen | — | — | |
| F4 | nog niet begonnen | — | — | |
| F5 | nog niet begonnen | — | — | |
| F6 | nog niet begonnen | — | — | |
| F7 | nog niet begonnen | — | — | |
| F8 | nog niet begonnen | — | — | |
| F9 | nog niet begonnen | — | — | |
| G1 | nog niet begonnen | — | — | |
| G2 | nog niet begonnen | — | — | |
| G2b | nog niet begonnen | — | — | |
| G3 | nog niet begonnen | — | — | |
| G4 | nog niet begonnen | — | — | |
| H1 | nog niet begonnen | — | — | |
| H2 | nog niet begonnen | — | — | |
| H3 | nog niet begonnen | — | — | |
| I1 | nog niet begonnen | — | — | |
| I2 | nog niet begonnen | — | — | |
| Z1 | nog niet begonnen | — | — | |
| Z2 | nog niet begonnen | — | — | |
| Z3 | nog niet begonnen | — | — | |
| Z4 | nog niet begonnen | — | — | |

## Skills
- `apple-design` (Handig): gelezen ja; toegepast tijdens bouw
- `mobile-native` (Handig): gelezen ja; toegepast tijdens bouw
- `break-ui` (Handig): gelezen ja; toegepast tijdens bouw en Fase 5
- `ui-ux-pro-max` (Handig): gelezen ja; toegepast tijdens bouw

## Designsysteem
- `DESIGN.md` bijgewerkt: nog niet (Fase 5)
- Wijkt af van het ontwerp: —
- Ontbrak in het systeem: —

## G4-functieoverzicht (MacBook beheer)
Wordt bijgewerkt in Fase 4.

## Aangepaste tests (met reden)
Nog geen.

## Keuzes die ik maakte
- Zie `docs/r06-3-plan.md`.

## Testresultaten
- Baseline voor start: `npm test` 87/87 groen; contrastcheck `docs/ontwerp/thema.css`: Alles leesbaar.

## Gewijzigde en nieuwe bestanden
Wordt bijgewerkt na elke fase.

## Data en migraties
- `supabase/migration_r06.sql` — nog te maken
- `supabase/migration_r06_na_live.sql` — nog te maken

## Wat niet lukte
Nog niets.

## Kon ik niet (voor Claude Code)
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r06.sql` uitvoeren | — | mag niet op de echte database (`AGENTS.md`) | Claude Code na controle, **vóór** keuren preview |
| `supabase/migration_r06_na_live.sql` uitvoeren | — | mag pas na livegang (eis I2) | Claude Code pas **na** het mergen |
| Preview keuren op echte iPhone, huis-iPad en MacBook | — | alleen Josse heeft de fysieke toestellen | Josse keurt Vercel-preview |
| Branch `r06-nieuw-ontwerp` mergen naar `main` | — | alleen Claude Code merget (`AGENTS.md`) | Claude Code na akkoord Josse op preview |

## Suggesties (niet gebouwd)
Nog geen.
