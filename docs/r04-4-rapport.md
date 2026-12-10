# Rapport ronde 04: verjaardagen, samen eten, woonkamer en boodschappen

**Branch:** r04-verjaardagen-eten-woonkamer-boodschappen (gepusht, niet gemerged) · **Laatste commit:** wordt bijgewerkt · **Status:** bezig (stap 5 klaar)

## Voortgangslogboek
- [x] Stap 0: Branch `r04-verjaardagen-eten-woonkamer-boodschappen`, `docs/r04-3-plan.md` en start van rapport aangemaakt (commit `80c1822`)
- [x] Stap 1: Database-migratie `supabase/migration_r04.sql` en SQL-tests (`tests/r04-sql-migratie.test.js`) (commit `d9f9269`)
- [x] Stap 2: Pure logica (`public/js/r04-logica.js`), Vandaag-logica & meldingen + tests (`tests/r04-logica.test.js`, `tests/r04-meldingen.test.js`) (commit `e8d91bb`)
- [x] Stap 3: API-laag (`public/js/api.js`) en r04 UI-module (`public/js/r04-ui.js`, `index.html`, `sw.js`) (commit `317335e`)
- [x] Stap 4: Inhaken in Vandaag, Agenda, Meer, iPad, MacBook Admin & CSS + integratietests (`tests/r04-ui-integratie.test.js`) (commit `5213fb4`)
- [x] Stap 5: Lokale mock-server (`tests/mock/server.js`) en volledige browsercontrole + screenshots (`docs/screenshots/r04/`)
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
- Tests: 70 van 70 groen (`npm test`) na Stap 4 (`dry_run` + gesimuleerde datums).
- Browsercontrole: 390×844 (mobiel: pop-ups, Vandaag, Boodschappen, Agenda, Meer), 1024×768 en 1194×834 (iPad & MacBook Admin), donker & licht thema; console-errors: 0; horizontale scroll: nee (`scrollWidth <= clientWidth` op alle schermen).
- Screenshots: `docs/screenshots/r04/` (29 screenshots van alle nieuwe/gewijzigde schermen in donker en licht).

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
- `public/js/vandaag.js` — open eetpolls in Openstaande acties + kaart Boodschappen (snel toevoegen & Alles bekijken)
- `public/js/agenda.js` — knop `+ Toevoegen` met 3 keuzes, verjaardagen/eetpolls/woonkamer in Maand & Lijst
- `public/js/settings.js` — Boodschappenlijst en Mijn verjaardag onder Meer → Overzichten
- `public/js/app.js` & `public/index.html` — iPad-knop Boodschappen, mobiele boodschappenroute zonder 6e tab, startup pop-ups & realtime refresh
- `public/js/admin.js` & `public/js/macbook.js` — admin beheer voor verjaardagen, eetpolls/woonkamer verwijderen en Boodschappenlijst
- `public/css/style.css` — vormgeving voor r04-onderdelen in donker en licht thema
- `tests/mock/server.js` — lokale mock-server (0 externe dependencies, WebSocket + RPC's + rollen via `?mock_role=...`)
- `docs/screenshots/r04/*.png` — 29 screenshots van alle schermen in 390×844, 1024×768 en 1194×834 (donker + licht)
- `tests/r04-ui-integratie.test.js` — integratietests voor alle nieuwe UI-koppelingen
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
