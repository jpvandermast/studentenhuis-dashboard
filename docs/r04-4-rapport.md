# Rapport ronde 04: verjaardagen, samen eten, woonkamer en boodschappen

**Branch:** r04-verjaardagen-eten-woonkamer-boodschappen (gepusht, niet gemerged) · **Laatste commit:** wordt bijgewerkt · **Status:** bezig (stap 3 klaar)

## Voortgangslogboek
- [x] Stap 0: Branch `r04-verjaardagen-eten-woonkamer-boodschappen`, `docs/r04-3-plan.md` en start van rapport aangemaakt (commit `80c1822`)
- [x] Stap 1: Database-migratie `supabase/migration_r04.sql` en SQL-tests (`tests/r04-sql-migratie.test.js`) (commit `d9f9269`)
- [x] Stap 2: Pure logica (`public/js/r04-logica.js`), Vandaag-logica & meldingen + tests (`tests/r04-logica.test.js`, `tests/r04-meldingen.test.js`) (commit `e8d91bb`)
- [x] Stap 3: API-laag (`public/js/api.js`) en r04 UI-module (`public/js/r04-ui.js`, `index.html`, `sw.js`)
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
- Tests: 66 van 66 groen (`npm test`) na Stap 2 (`dry_run` + gesimuleerde datums).
- Syntax: `node --check` groen op alle gewijzigde bestanden.

## Gewijzigde en nieuwe bestanden
- `docs/r04-3-plan.md` — uitvoeringsplan voor ronde 04
- `docs/r04-4-rapport.md` — dit voortgangs- en eindrapport
- `supabase/migration_r04.sql` — additieve en idempotente SQL-migratie (verjaardagen, eetpolls, woonkamerreserveringen, boodschappen, meldingsoorten, RLS en `SECURITY DEFINER`-functies)
- `public/js/r04-logica.js` — pure logica voor verjaardagen (incl. 29 feb), eetpolls, woonkamerreserveringen (incl. na middernacht & overlap), boodschappen (24-uursregel) en pop-upvolgorde
- `public/js/vandaag-logica.js` — telt open eetpolls mee in `collectOpenActions`
- `api/_notify-channel.js` — ondersteunt `eetpoll_id` bij agendameldingslogs
- `api/notifications/cron.js` — dagelijkse 10:00-verjaardagsmelding (C4, C5, H5) met dedup en `dry_run`
- `api/notifications/event.js` — `eetpoll_nieuw`-melding bij nieuwe eetpoll (D3, H5)
- `public/js/api.js` — Realtime-subscriptions en 15 RPC-aanroepen voor r04
- `public/js/r04-ui.js` — pop-ups (verjaardag & eetpoll), formulieren, agenda-kaarten, mobiele boodschappenlijst en iPad-boodschappenmodal
- `public/index.html` & `public/sw.js` — scripts opgenomen en service worker cache bijgewerkt (`huize-simba-v8`)
- `tests/r04-sql-migratie.test.js` — controle op `sd_`-prefix, RLS, `SECURITY DEFINER` + `search_path` en expliciete `REVOKE`/`GRANT`-rechten
- `tests/r04-logica.test.js` — unit-tests voor verjaardagen, eetpolls, woonkamer en boodschappen
- `tests/r04-meldingen.test.js` — unit-tests voor verjaardagscron en `eetpoll_nieuw` (`dry_run`)

## Data en migraties
- `supabase/migration_r04.sql` — voegt verjaardagskolommen toe aan `sd_huisgenoten`, maakt `sd_eetpolls`, `sd_eetpoll_antwoorden`, `sd_woonkamer_reserveringen` en `sd_boodschappen` aan met RLS, breidt `sd_agenda_melding_logs` uit voor `verjaardag` en `eetpoll_nieuw`, en zet alle RPC-functies klaar — **nog niet uitgevoerd**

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
