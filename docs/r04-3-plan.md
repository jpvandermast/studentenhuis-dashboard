# Plan ronde 04: verjaardagen, samen eten, woonkamer en boodschappen

*Branch: r04-verjaardagen-eten-woonkamer-boodschappen · Uitvoering: in rondes*

## Wat ik heb gelezen
- `AGENTS.md`: statische HTML/CSS/JS in `public/`, CommonJS functies in `api/`, gedeeld Supabase-project (`sd_`-prefix, RLS aan, alleen Claude Code draait migraties), geen geheimen in de repo, geen echte meldingen/mails versturen bij testen.
- `docs/r04-1-eisen.md` en `docs/r04-2-opdracht-antigravity.md`: eisen voor verjaardagen (C1–C5), samen eten (D1–D6), woonkamer reserveren (E1–E5), boodschappenlijst (F1–F5), indeling-aanvullingen (B2, B5–B7, B11, B13–B16), meldingen (H5) en algemene eisen (Z1–Z5).
- `docs/r03-3-plan.md`, `docs/r03-5-review.md` en `docs/r03-0-onderzoek-ui.md`: indeling uit ronde 03, max. 5 hoofdtabs en max. 3 segmenten op mobiel, iPad 48 px + "Wie ben je?" met 60s-reset, MacBook 4 groepen, en aandachtspunten uit de review (`REVOKE EXECUTE ... FROM anon, authenticated`, mock-server mee committen, volledige screenshots).
- `README.md`, `public/`, `api/`, `supabase/` en `tests/`: bestaande modulaire opzet (`nav-ui.js`, `vandaag.js`, `agenda.js`, `settings.js`, `macbook.js`, `admin.js`, `_notify-channel.js`, `cron.js`, `event.js`).

## Techniek (mijn keuzes)
- Stack: bestaande statische HTML/CSS/JS in `public/` (geen build-stap), Node CommonJS in `api/`, en `node:test` in `tests/`.
- Datamodel: kolommen `verjaardag_dag` en `verjaardag_maand` op `sd_huisgenoten`, vier nieuwe tabellen (`sd_eetpolls`, `sd_eetpoll_antwoorden`, `sd_woonkamer_reserveringen`, `sd_boodschappen`), uitgebreide check-constraint op `sd_agenda_melding_logs`, en één centrale laadfunctie `sd_get_r04_state()` (zelfde patroon als `sd_get_anytimers_state`).
- Schermopbouw: pure UMD-logica in `public/js/r04-logica.js`, nieuwe UI-module `public/js/r04-ui.js` (`SD.r04`) voor pop-ups, formulieren, agenda-items en boodschappenlijst, ingehaakt in `vandaag.js`, `agenda.js`, `settings.js`, `app.js`, `admin.js` en `macbook.js`.
- Testen: lokale mock-server `tests/mock/server.js` zonder externe dependencies zodat alle schermen lokaal ingelogd klikbaar en te controleren zijn.

## Fases
- **Fase 2 (deze ronde — r04):** Alle eisen uit `docs/r04-1-eisen.md`: `B2` (aanvulling), `B5`, `B6` (aanvulling), `B7`, `B11`, `B13`, `B14`, `B15`, `B16`, `C1`–`C5`, `D1`–`D6`, `E1`–`E5`, `F1`–`F5`, `H5` en `Z1`–`Z5`.
- **Fase 3 (volgende ronde — r05):** `G1`, `G2`, `G3`, `H1`, `H2`, `H3`, `H4` (meldingenlijst in app, agenda-schakelaars + ICS-filter, push-bewaartijd en meldingentests).

## Aanpak in gewone taal
Ik bouw de vier nieuwe onderdelen in zes overzichtelijke stappen op de r04-branch. Eerst leg ik de database-uitbreiding en alle rechten in `supabase/migration_r04.sql` vast, zonder die op de echte database uit te voeren. Daarna schrijf ik alle reken- en validatieregels (zoals 29 februari, tijden na middernacht, overlap-controle en de 24-uursregel voor boodschappen) in één losse logicamodule met uitgebreide tests, en haak ik de nieuwe meldingen in op het bestaande meldingenpad. Vervolgens bouw ik de API-aanroepen en de nieuwe schermen en pop-ups, en koppel ik die netjes in Vandaag, Agenda, Meer, de huis-iPad en de MacBook-admin. Tot slot controleer ik alles met een lokale mock-server en een echte browser op telefoon, iPad en MacBook in donker en licht thema.

## Stappen
| # | Stap | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 0 | Branch, plan en start rapport aanmaken | — | `docs/r04-3-plan.md`, `docs/r04-4-rapport.md` | `git status` & push |
| 1 | Database-migratie en SQL-tests | C1–C5, D1–D6, E1–E5, F1–F4, H5, Z2 | `supabase/migration_r04.sql`, `tests/r04-sql-migratie.test.js` | `npm test` |
| 2 | Pure logica, Vandaag-logica & meldingen + tests | B2, C3–C5, D1–D6, E1–E5, F1–F4, H5, Z1, Z4 | `public/js/r04-logica.js`, `public/js/vandaag-logica.js`, `api/_notify-channel.js`, `api/notifications/cron.js`, `api/notifications/event.js`, `tests/r04-*.test.js` | `npm test` (incl. `dry_run`) |
| 3 | API-laag & r04 UI-module (pop-ups, formulieren, boodschappen) | B11, B14–B16, C1–C2, D1–D6, E1–E5, F1–F4 | `public/js/api.js`, `public/js/r04-ui.js`, `public/index.html`, `public/sw.js` | `npm test` & `node --check` |
| 4 | Inhaken in Vandaag, Agenda, Meer, iPad, MacBook Admin & CSS | B2, B5–B7, B11, B13–B16, F5 | `public/js/vandaag.js`, `public/js/agenda.js`, `public/js/settings.js`, `public/js/app.js`, `public/js/admin.js`, `public/js/macbook.js`, `public/css/style.css`, `tests/r04-ui-integratie.test.js` | `npm test` & `node --check` |
| 5 | Lokale mock-server & browsercontrole + screenshots | Z1, Z3, alle schermen | `tests/mock/server.js`, `docs/screenshots/r04/*.png` | browser op 390×844, 1024×768, 1194×834 (donker + licht) |
| 6 | Documentatie, eindrapport & prompt Claude Code | Z5 | `README.md`, `AGENTS.md`, `docs/r04-4-rapport.md` | `npm test`, `node --check`, `git status` |

## Data (Supabase)
- Uitbreiding `sd_huisgenoten`: kolommen `verjaardag_dag`, `verjaardag_maand` + check-constraint.
- Nieuwe tabellen (allemaal prefix `sd_`, RLS aan): `sd_eetpolls`, `sd_eetpoll_antwoorden`, `sd_woonkamer_reserveringen`, `sd_boodschappen`.
- Uitbreiding `sd_agenda_melding_logs`: `soort` aangevuld met `'verjaardag'` en `'eetpoll_nieuw'`, plus optionele kolom `eetpoll_id`.
- RLS: `SELECT` voor `anon, authenticated`; direct schrijven alleen voor `sd_is_admin()`. Gewone acties gaan via `SECURITY DEFINER`-functies (`SET search_path = public`) met expliciete `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` en gerichte `GRANT`s (iPad-functies alleen op actief lid, telefoon-functies alleen `authenticated`).
- Migratiebestand: `supabase/migration_r04.sql` (additief, idempotent; **niet** uitgevoerd op de echte database).

## Keuzes en aannames
- **29 februari (C3):** in een jaar zonder schrikkeldag verschijnt een verjaardag op 29 februari in de agenda en voor de 10:00-melding op **28 februari**.
- **Maker eetpoll standaard op Ja (D2):** bij het aanmaken van een eetpoll (telefoon of iPad) wordt de maker automatisch met antwoord `ja` opgeslagen.
- **Woonkamer eindtijd na middernacht (E2):** als `tot` vroeger ligt dan `van` én `tot <= 06:00` (bijv. 20:00 tot 01:00), wordt dit automatisch als volgende dag herkend; voor tijden ná 06:00 moet het vinkje "Loopt door na middernacht" aan staan (anders wordt bijv. 20:00 tot 18:00 op dezelfde dag geweigerd). Gelijke begintijd en eindtijd (`20:00` tot `20:00`) en duur > 24 uur worden altijd geweigerd.
- **Pop-up volgorde bij openen op telefoon (C1, D4):** bij meerdere open pop-ups verschijnt eerst de verjaardagspop-up ("Wanneer ben je jarig?"), daarna de open eetpolls één voor één. Op de gedeelde iPad verschijnen nooit pop-ups.
- **Boodschappenlijst zonder zesde tab (B7):** opent op mobiel als rustig subscherm met `← Terug`-knop (vanuit Vandaag en Meer) zonder extra onderbalktab; op de huis-iPad als modal via knop `Boodschappen` in de Turven-zijbalk (alleen bekijken + toevoegen via "Wie ben je?").
- **Admin-indeling MacBook (B13):** verjaardag invullen/wijzigen zit in *Huisgenoten & accounts*; eetpolls en woonkamerreserveringen verwijderen onder *Huisactiviteiten* (naast Datumprikkers); boodschappen verwijderen in het nieuwe zijbalkonderdeel *Boodschappenlijst* onder *Algemeen* (3 items, binnen max. 5).
- **Verjaardagen in Agenda Lijst (C3):** de lijstweergave toont verjaardagen voor de komende 365 dagen; eetpolls en woonkamerreserveringen vanaf vandaag zonder bovengrens.

## Wat ik niet kan doen
- `supabase/migration_r04.sql` uitvoeren op de echte Supabase-database (regel: dat doet Claude Code na controle).
- Branch `r04-verjaardagen-eten-woonkamer-boodschappen` mergen naar `main` (regel: alleen Claude Code merget).
