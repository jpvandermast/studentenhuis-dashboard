# Plan ronde 03: nieuwe navigatie, anytimer-fix en nieuwe functies

*Branch: r03-navigatie-en-functies · Uitvoering: in rondes*

## Wat ik heb gelezen
- `AGENTS.md`: statische HTML/CSS/JS in `public/`, CommonJS functies in `api/`, gedeeld Supabase-project (`sd_`-prefix, RLS aan, alleen Claude Code draait migraties), geen geheimen in de repo.
- `docs/r03-1-eisen.md` en `docs/r03-2-opdracht-antigravity.md`: eisen A t/m H en Z; uitvoering in rondes (alleen fase 1 bouwen, rest in dit plan zetten voor `r04`).
- `docs/r03-0-onderzoek-ui.md`: optie A voor telefoon (5 tabs: Vandaag, Turven, Taken, Agenda, Meer; max. 3 segmenten; min. 44 px tikdoelen), iPad zonder Vandaag (min. 48 px knoppen + tandwiel), MacBook met 4 zijbalkgroepen.
- `public/js/anytimers-logica.js`, `anytimers.js`, `admin.js`: de matrix zet nu rij = houder en kolom = op wie, en kapt namen af (`slice(0, 3)` / `slice(0, 4)`).
- `public/js/app.js`, `huistaken.js`, `agenda.js`, `settings.js`, `macbook.js`, `supabase/migration_r02.sql`: huidige schermen, navigatie en SQL-structuur.

## Techniek (mijn keuzes)
- Stack: bestaande statische HTML/CSS/JS (`public/`, geen build-stap) + Node-tests (`tests/*.test.js`).
- Datamodel: in Fase 1 alleen de eenmalige zelf-beschermde omwisseling `sd_r03_swap_anytimers_once()` in `supabase/migration_r03.sql` via `sd_instellingen`. Nieuwe tabellen voor Verjaardagen, Samen eten, Woonkamer en Boodschappen komen in Fase 2.
- Schermopbouw: één herbruikbare component `public/js/nav-ui.js` (`SD.ui`) voor onderbalk en segmentbalk, centrale navigatiestate in `app.js`, en een los `vandaag-logica.js` + `vandaag.js` voor het actiegestuurde startscherm.

## Fases
- **Fase 1 (deze ronde — r03):** Anytimer-bord omdraaien, leesbaar maken en eenmalige data-omwisseling + nieuwe navigatiestructuur op Telefoon, Huis-iPad en MacBook.
  - Eisen: `A1`, `A2`, `A3`, `A4`, `A5`, `A6`, `A7`, `A8`, `B1`, `B2` (basis: Openstaande acties [RSVP, ruilverzoeken, bijna-sluitende datumprikkers], Snel turven in 1 tik, Jouw taak deze week, Eerstvolgende in agenda), `B3`, `B4`, `B6` (basis: Instellingen & meer met Jouw app, Account, Overzichten [Jaaroverzicht, Alle taakbeschrijvingen], Beheer), `B8`, `B9`, `B10`, `B12`, en `Z1`–`Z5` (voor Fase 1).
- **Fase 2 (volgende ronde — r04):** Verjaardagen, Samen eten (poll), Woonkamer reserveren en Boodschappenlijst + koppeling met Vandaag, Agenda (`+ Toevoegen`), Meer, Huis-iPad en MacBook Admin.
  - Eisen: `C1`–`C5`, `D1`–`D6`, `E1`–`E5`, `F1`–`F5`, `B2` (aanvulling: Boodschappen-kaart en open eetpolls op Vandaag), `B5` (`+ Toevoegen` met keuze Activiteit / Woonkamer reserveren / Samen eten), `B6` (aanvulling: Boodschappenlijst & Mijn verjaardag onder Meer), `B7`, `B11`, `B13`, `B14`, `B15`, `B16`, `H5`.
- **Fase 3 (ronde daarna — r05):** Meldingenlijst (vangnet in app), agenda-koppeling per onderdeel (schakelaars + ICS-filter), push-bewaartijd (TTL) en test/controle van huistaakmeldingen.
  - Eisen: `G1`, `G2`, `G3`, `H1`, `H2`, `H3`, `H4` (en eindcontrole `H5`).

## Aanpak in gewone taal
Ik bouw ronde 03 in duidelijke stappen op een eigen branch. Eerst draai ik de anytimer-matrix om (kolom = houder, rij = op wie) en schrijf ik een beveiligde eenmalige database-omwisseling zodat bestaande standen precies op dezelfde plek blijven staan maar wel kloppen. Daarna maak ik het iPad-bord en het adminbord volledig leesbaar met onafgekapte namen en zonder horizontaal scrollen. Vervolgens bouw ik één vaste navigatiecomponent voor de nieuwe telefoon-indeling (Vandaag, Turven, Taken, Agenda, Meer), verhoog ik de knoppen op iPad naar 48 px met een tandwiel voor Instellingen, en groepeer ik het MacBook-menu in 4 blokken. Na elke stap draai ik tests en controleer ik alle schermen op echte formaten in donker en licht.

## Stappen
| # | Stap | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 0 | Branch, plan en rapport aanmaken | — | `docs/r03-3-plan.md`, `docs/r03-4-rapport.md` | git status & push |
| 1 | SQL eenmalige omwisseling, matrix-logica & tests | A1, A4, A5, A6, A8, Z2 | `supabase/migration_r03.sql`, `public/js/anytimers-logica.js`, `tests/r02-anytimers.test.js`, `tests/r03-*.test.js` | `npm test` |
| 2 | Anytimers UI iPad whiteboard & Admin matrix | A1, A2, A3, A6, A7 | `public/js/anytimers.js`, `public/js/admin.js`, `public/css/style.css` | `npm test` + browser |
| 3 | Navigatiecomponenten & Vandaag-startscherm | B1, B2 (basis), B4, B9 | `public/js/nav-ui.js`, `public/js/vandaag-logica.js`, `public/js/vandaag.js`, `public/index.html`, `public/sw.js`, `public/js/app.js`, `tests/r03-vandaag-logica.test.js` | `npm test` + browser 390×844 |
| 4 | Taken, Agenda-balk, Meer, iPad & MacBook | B3, B6 (basis), B8, B9, B10, B12 | `public/js/huistaken.js`, `public/js/agenda.js`, `public/js/settings.js`, `public/js/push-ui.js`, `public/js/macbook.js`, `public/css/style.css`, `tests/r03-navigatie.test.js` | `npm test` + browser |
| 5 | Browsercontrole alle apparaten × donker/licht | A2, A3, B1–B12, Z3 | `docs/screenshots/r03/*.png` | browser-subagent (390×844, 1024×768, 1194×834, 1440×900) |
| 6 | Documentatie, eindrapport & prompt Claude Code | B8, Z1, Z4, Z5 | `AGENTS.md`, `README.md`, `docs/r03-4-rapport.md` | `npm test` + git status |

## Data (Supabase)
- Nieuwe functie (prefix `sd_`): `public.sd_r03_swap_anytimers_once()` (`SECURITY DEFINER`, `SET search_path = public`, alleen uitvoerbaar door `service_role`), gebruikt `public.sd_instellingen` (sleutel `r03_anytimers_richting_omgewisseld`) met RLS aan zodat de omwisseling maar één keer draait.
- Migratiebestand: `supabase/migration_r03.sql` (additief en idempotent; niet uitgevoerd op de echte database).

## Keuzes en aannames
- **Omwisseling alleen voor `bron = 'admin'` (`sd_anytimers`) en alle rijen van `sd_anytimer_correcties`:** Alle 25 bestaande rijen zijn via het oude admin-bord ingevoerd (`bron = 'admin'`). Als een huisgenoot vóór livegang zelf een anytimer via telefoon of iPad toevoegt (`telefoon`/`ipad`), staat die al in de goede richting en blijft ongemoeid.
- **Zelf-bescherming met atomaire sleutel in `sd_instellingen`:** Een `INSERT ... ON CONFLICT (sleutel) DO NOTHING` voorkomt dat de omwisseling ooit twee keer gebeurt (eis A5).
- **Verticale kolomkoppen op iPad-whiteboard:** Op het 11×11 bord voor de iPad staan de volledige voornamen verticaal (van onder naar boven) in de kopregel zodat alle namen volledig leesbaar zijn zonder horizontale scroll op 1024×768 én 1194×834. Op de MacBook Admin-matrix staan de volledige namen horizontaal (en op smallere schermen ≤ 1120 px verticaal) met `−` en `+` knoppen van minimaal 30–34 px onder het getal.
- **Datumprikker "sluit bijna" op Vandaag:** Een open datumprikker telt als bijna sluitend als de gebruiker is uitgenodigd, nog niet heeft gestemd en de deadline vandaag t/m over 3 dagen valt.
- **iPad automatisch terug naar Turven:** Naast de bestaande timers keert de iPad na 5 minuten zonder aanraking terug naar `Turven → Turven` zodat het gedeelde scherm altijd weer op Turven staat (eis B10).
- **Geen lege knoppen voor Fase 2:** Boodschappen, Verjaardagen, Woonkamer reserveren en Samen eten worden in Fase 1 niet als dode knoppen getoond; die haken in Fase 2 aan.

## Wat ik niet kan doen
- `supabase/migration_r03.sql` draaien op de echte Supabase-database (dat doet Claude Code na controle).
- Meldingen in productie echt versturen of `CRON_SECRET` / GitHub Actions controleren (Fase 3 / Claude Code).
- Branch `r03-navigatie-en-functies` mergen naar `main` (alleen Claude Code merget).
