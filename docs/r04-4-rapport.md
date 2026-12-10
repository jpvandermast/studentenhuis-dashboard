# Rapport ronde 04: verjaardagen, samen eten, woonkamer en boodschappen

**Branch:** r04-verjaardagen-eten-woonkamer-boodschappen (gepusht, niet gemerged) · **Laatste commit:** wordt bijgewerkt · **Status:** gestopt bij stap 0 (bezig)

## Voortgangslogboek
- [x] Stap 0: Branch `r04-verjaardagen-eten-woonkamer-boodschappen`, `docs/r04-3-plan.md` en start van rapport aangemaakt
- [ ] Stap 1: Database-migratie `supabase/migration_r04.sql` en SQL-tests
- [ ] Stap 2: Pure logica (`public/js/r04-logica.js`), Vandaag-logica & meldingen + tests
- [ ] Stap 3: API-laag & r04 UI-module (`public/js/r04-ui.js`)
- [ ] Stap 4: Inhaken in Vandaag, Agenda, Meer, iPad, MacBook Admin & CSS
- [ ] Stap 5: Lokale mock-server (`tests/mock/server.js`) & browsercontrole + screenshots
- [ ] Stap 6: Documentatie (`README.md`, `AGENTS.md`), eindrapport en korte prompt voor Claude Code

## Per eis
*(Wordt per stap bijgewerkt en aan het einde volledig ingevuld.)*

## Keuzes die ik maakte
- Zie `docs/r04-3-plan.md` onder "Keuzes en aannames" (29 februari op 28 februari, maker eetpoll standaard op Ja, woonkamer na middernacht, pop-up volgorde, Boodschappen zonder 6e tab, MacBook-indeling, verjaardagen in Lijstweergave).

## Testresultaten
- Nog niet afgerond.

## Gewijzigde en nieuwe bestanden
- `docs/r04-3-plan.md` — uitvoeringsplan voor ronde 04
- `docs/r04-4-rapport.md` — dit voortgangs- en eindrapport

## Data en migraties
- Nog aan te maken in Stap 1 (`supabase/migration_r04.sql`).

## Wat niet lukte
- Nog niets tegengekomen.

## Kon ik niet (voor Claude Code)
Claude Code probeert deze taken eerst zelf. Pas wat dan nog overblijft, gaat naar Josse.
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r04.sql` uitvoeren op echte database | — | mag niet op de echte database (regel in `AGENTS.md`) | Claude Code na controle |
| Branch mergen naar `main` | — | alleen Claude Code merget naar `main` (regel in `AGENTS.md`) | Claude Code na controle |

## Suggesties (niet gebouwd)
- *(Nog geen)*
