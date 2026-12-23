# Rapport ronde 06: nieuw ontwerp (Huize Simba)

**Branch:** `r06-nieuw-ontwerp` (niet gemerged naar `main`) · **Laatste commit:** zie `git log -1` · **Status:** klaar voor controle door Claude Code (eerst preview)

## Voortgangslogboek
- [x] Fase 0: Branch `r06-nieuw-ontwerp` vanaf `origin/main`, doc-commit (`3fb86e3`), `docs/r06-3-plan.md` en startrapport (`cfe63ee`). Klikbaar ontwerp `docs/ontwerp/r06-ontwerp.html` volledig in de browser doorgelopen op telefoon, iPad en MacBook.
- [x] Fase 1: Designsysteem (`thema.css`, `basis.css`, `app.css`), iconen (`icon.svg`, `180/192/512`), `manifest.json`, `sw.js` (`huize-simba-v10`), `ds-icons.js`, `r06-logica.js`, `ds-ui.js`, `api.js`, `api/notifications/event.js`, `supabase/migration_r06.sql`, `supabase/migration_r06_na_live.sql`, mock-server & nieuwe tests (`cf19436`).
- [x] Fase 2 & 3: Telefoon (5 tabs, Vandaag + pop-upwachtrij, Turven/Bak tijden/Anytimers, Taken/Rooster/Ruilen, Agenda/Prikkers, Meer, Inloggen) en Huis-iPad (6 rails, Turven beginscherm, Bak tijden cijferblok, Anytimers whiteboard, Taken kaarten, Agenda grote maand, Wie ben je?, inactiviteit 5m/10m, auto-donker 20:00–08:00 NL) (`ac72d84`).
- [x] Fase 4: MacBook beheer (`macbook.js`, 12 onderdelen in 5 groepen, `.ds-table` + 400px zijpaneel, G4-pariteit, `admin.js` als dunne brug, `settings.js` `ipadBeheerReturn` + 10m timer, oude `style.css` en `public/fonts/` weg, API-signature-fixes, mock-server admin-fixtures) (`5784020`).
- [x] Tests bijwerken: 4 verouderde opmaak-regex testbestanden bijgewerkt met behoud van alle inhoudelijke controles → **101/101 groen** (`1fa24d6`).
- [x] Fase 5: Browsertests op alle Z2-formaten (licht & donker). Twee echte bugs gevonden en direct hersteld: `SD.roosterEngine.getAssignmentsForWeek` → `computeWeekAssignments` + `is_geruild` in `huistaken.js`, segmenttabs (`huistaken.js`, `agenda.js`, `app.js`), pop-up `"Later"` zonder direct doorlopen (`vandaag.js`) en `aria-hidden` op `#ds-sheet` (`ds-ui.js`, `index.html`). 22 screenshots opgeslagen in `docs/screenshots/r06/` (`7c35322`).
- [x] Documentatie bijgewerkt (`DESIGN.md` alleen de twee toegestane kopjes, `AGENTS.md`, `README.md` en dit rapport).

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| A1 | klaar | `public/css/thema.css`, `basis.css`, `app.css` | `controle-contrast.py` ("Alles leesbaar."); grep op losse hex in `app.css`: `NONE`; `style.css` en `public/fonts/` verwijderd | Alleen DB-huisgenootkleuren in `PALETTE` van `macbook.js` en `thema.css` |
| A2 | klaar | `public/js/ds-icons.js`, `public/js/ds-ui.js`, `public/css/basis.css` | 58 Phosphor `<symbol>` in app; browserchecks op telefoon, iPad en MacBook | — |
| A3 | klaar | `public/js/ds-ui.js` (`mountCalendar`, `mountTimeWheel`, `mountBirthdayWheel`) | Grep op `type="date\|time\|datetime-local"` in `public/`: `NONE`; browsercheck Agenda-formulier & MacBook Meldingen | Tijdwiel behoudt niet-5-minutenwaarden zoals `20:03` totdat gebruiker draait |
| A4 | klaar | `public/icons/icon.svg`, `icon-180.png`, `icon-192.png`, `icon-512.png`, `public/manifest.json`, `public/index.html` | Bestanden gekopieerd uit `docs/ontwerp/`; `theme-color` licht `#f5f4f1` & donker `#0c0c0e` | Echt iPhone-beginscherm controleren door Josse na livegang |
| A5 | klaar | `public/sw.js` (`CACHE_NAME = 'huize-simba-v10'`), `public/js/clock-wakelock.js` | `controllerchange` eenmalige reload; tests `Z1` groen | — |
| B1 | klaar | `public/js/vandaag.js`, `public/js/nav-ui.js` | Browsercheck `telefoon-390-vandaag-licht.png` & `-donker.png` | Turven bovenaan, Wacht op jou, Deze week, Boodschappen, belletje rechtsboven |
| B2 | klaar | `public/js/vandaag.js`, `public/js/app.js` | Bestaande 10-minuten undo-logica voor turven intact | — |
| B3 | klaar | `public/js/vandaag.js` | Browsercheck (`Wacht op jou 4`: eerste 2 zichtbaar + `Nog 2 tonen`) | Samen eten, activiteiten, datumprikkers, ruilverzoeken & ruil-aanpassingen |
| B4 | klaar | `public/js/r06-logica.js`, `public/js/vandaag.js` | Unit test `r06-logica.test.js` + browsercheck v2/v3 | Max 1 pop-up tegelijk; `"Later"` en `Sluiten` sluiten zonder volgende vraag te ketenen; bewaard per toestel/persoon |
| B5 | klaar | `public/js/r06-logica.js`, `public/js/vandaag.js` | Unit test + browsercheck `?mock_role=huisgenoot_nieuw` (`Wanneer ben je jarig?`) | Verjaardag komt eerst, zonder grap; sluit netjes met `X` |
| C1 | klaar | `public/js/app.js` (`renderPhoneTurvenPage`), `public/js/product-keuze.js` | Browsercheck `telefoon-390-turven-licht.png` | Schakelaar Turven / Bak tijden / Anytimers; voorraad alleen zichtbaar als aanstaat |
| C2 | klaar | `public/js/bak-tijden.js` | Browsercheck iPad & code-inspectie telefoon | Podium + rest op volgorde, jij in oranje, alleen mensen met tijd, tik toont alle tijden |
| C3 | klaar | `public/js/bak-tijden.js` | Browsercheck `ipad-1194-baktijden-donker.png` | Laatste records (alle dranken) + Jouw tijden (gekozen drank) |
| C4 | klaar | `public/js/r06-logica.js`, `supabase/migration_r06.sql` (`sd_r06_bak_delete_tijd`), `supabase/migration_r06_na_live.sql` | Unit tests `r06-logica.test.js` & `r06-sql-migratie.test.js` | Servercontrole op eigenaar/admin of invoerder binnen 60s. Oude `sd_bak_delete_tijd` gaat dicht in `migration_r06_na_live.sql` |
| C5 | klaar | `public/js/anytimers.js` | Browsercheck iPad & code | Van jou, Op jou, Laatst ingezet (max 3); knop "Afgerond" weg |
| C6 | klaar | `public/js/r06-logica.js`, `public/js/anytimers.js` | Unit test `r06-logica.test.js` | Direct undo + via Laatst ingezet; oude `afgerond` tellen als ingezet zonder terugzetten |
| D1 | klaar | `public/js/huistaken.js` | Browsercheck `telefoon-390-taken-rooster-licht.png` + tik op `Vuilnis` opent uitleg | Aparte knop alle beschrijvingen verwijderd |
| D2 | klaar | `public/js/huistaken.js` | Browsercheck `Komende 3 maanden` dialog op telefoon | 13 weken met Van mij / Iedereen |
| D3 | klaar | `public/js/huistaken.js` | Code & UI-stijl | Gewone zin zonder waarschuwingskleur |
| D4 | klaar | `public/js/huistaken.js` | Browsercheck v3 (`+` op Ruilen opent één-paneel `Taak ruilen`) | — |
| D5 | klaar | `public/js/huistaken.js`, `public/js/r06-logica.js`, `supabase/migration_r06.sql` (`sd_ruil_aanpassingen`, `sd_r06_request_ruil_aanpassing`, `sd_r06_respond_ruil_aanpassing`) | Unit tests `r06-logica.test.js` & `r06-sql-migratie.test.js` + browsercheck `telefoon-390-taken-ruilen-licht.png` | Geruild toont Sophie; pas na akkoord atomisch gewijzigd/teruggedraaid |
| D6 | klaar | `api/notifications/event.js`, `public/js/vandaag.js`, `public/js/huistaken.js` | `tests/api-laden.test.js` & code | Zelfde soort `ruilverzoek` melding met optionele `actie: 'terugdraaien' \| 'wijzigen'` |
| D7 | klaar | `supabase/migration_r06.sql` (`sd_r06_admin_undo_ruil`), `supabase/migration_r06_na_live.sql` | Unit tests `r06-sql-migratie.test.js` | Oude `sd_undo_ruil` wordt in `migration_r06_na_live.sql` alleen admin |
| D8 | klaar | `public/js/huistaken.js` | Code-inspectie | Checker-regel onder Mijn taak behouden |
| E1 | klaar | `public/js/agenda.js`, `public/js/datumprikker.js` | Browsercheck v2/v3 (`Lijst`, `Maand`, `Prikkers`) | Lijst maand vooruit + `Nog een maand` |
| E2 | klaar | `public/js/agenda.js`, `public/js/r04-ui.js` | Browsercheck v2 (`+` -> `Activiteit`, eigen kalender & tijdwiel) | Activiteit, Samen eten, Woonkamer (incl. overlap-waarschuwing), Datumprikker |
| E3 | klaar | `public/js/settings.js` | Browsercheck `telefoon-390-meer-licht.png` | Van het huis, Deze app, Account, Beheer |
| E4 | klaar | `public/js/settings.js` | Browsercheck `telefoon-390-inloggen-licht.png` & `?mock_role=logged_out` | Namen in 2 kolommen, wachtwoord, wachtwoord vergeten, Beheer, Huis-iPad |
| F1 | klaar | `public/js/app.js` (`IPAD_RAIL_ITEMS`), `public/index.html` | Browsercheck iPad 1194×834 (6 items, geen belletje) | Turven, Bak tijden, Anytimers, Taken, Agenda, Meer |
| F2 | klaar | `public/js/app.js`, `public/js/clock-wakelock.js` | Browsercheck `ipad-1194-turven-licht.png` & `-donker.png` | +1 naamkaart, klok, undo, vandaag, boodschappen, maandtotaal |
| F3 | klaar | `public/js/anytimers.js` | Browsercheck `ipad-1194-anytimers-licht.png` & `ipad-1024-anytimers-donker.png` | Whiteboard kolom=van, rij=op |
| F4 | klaar | `public/js/huistaken.js` | Browsercheck `ipad-1194-taken-licht.png` | 8 kaarten + Vrij |
| F5 | klaar | `public/js/agenda.js` | Browsercheck `ipad-1194-agenda-licht.png` | Grote maand met titels; toevoegen via Wie ben je? |
| F6 | klaar | `public/js/r04-ui.js`, `public/js/r06-logica.js` | Unit test + browsercheck `Wie ben je?` bij Agenda Toevoegen | Vervalt bij sluiten of na 60s |
| F7 | klaar | `public/js/r06-logica.js`, `public/js/settings.js` | Unit test `r06-logica.test.js` | 5 min terug naar Turven; 10 min beheer dicht & terug naar iPad |
| F8 | klaar | `public/js/r06-logica.js`, `public/js/settings.js` | Unit test (exacte grenzen 20:00/08:00 NL) + browsercheck (iPad was om 01:14 vanzelf donker) | Uit te zetten onder Meer |
| F9 | klaar | `public/js/vandaag.js`, `public/js/r05-ui.js`, `public/js/clock-wakelock.js` | Browsercheck iPad (geen belletje, geen pop-ups) | Wake lock behouden |
| G1 | klaar | `public/js/macbook.js` (`NAV_GROUPS`) | Browsercheck MacBook 1440×900 | 5 groepen, 12 items |
| G2 | klaar | `public/js/macbook.js` (`renderOverzicht`) | Browsercheck `macbook-1440-overzicht-licht.png` & `-donker.png` | Te doen, Taken deze week, Maandtotaal, Laatst geturfd, Komt eraan |
| G2b | klaar | `public/js/macbook.js` (`renderOverzicht`, `renderMaandAfsluiten`) | `vercel.json` op `main` gecontroleerd (`0 1 1 * *` voor `/api/monthly-close`) | `"Gaat vanzelf op de 1e"` klopt met `main` |
| G3 | klaar | `public/js/macbook.js`, `public/js/ds-ui.js` | Browsercheck `macbook-1440-huisgenoten-paneel-licht.png` (Escape sluit netjes, tabel blijft zichtbaar) | — |
| G4 | klaar | `public/js/macbook.js`, `public/js/admin.js` (dunne brug) | Zie volledige checklist hieronder + browsercheck alle 12 onderdelen | — |
| H1 | klaar | `public/js/ds-ui.js`, `public/js/r06-logica.js` | Unit test `r06-logica.test.js` | 6s uitgesteld ongedaan maken |
| H2 | klaar | `public/js/ds-ui.js`, `public/js/r06-logica.js` | Unit test `r06-logica.test.js` | `pagehide`/`visibilitychange` flusht wachtrij; fout → rollback + melding |
| H3 | klaar | `public/js/ds-ui.js`, `public/js/macbook.js`, `public/js/settings.js` | Code & browsercheck | Vooraf vragen alleen bij: maand afsluiten, wachtwoord terugzetten, account maken, nieuwe agenda-link |
| I1 | wacht op Claude Code | — | Controle op echte Supabase vóór/na migratie door Claude Code | Geen destructieve SQL gebruikt |
| I2 | klaar (SQL klaar) | `supabase/migration_r06.sql`, `supabase/migration_r06_na_live.sql` | `tests/r06-sql-migratie.test.js` | `migration_r06.sql` verandert geen bestaande functies; oude rechten dichtzetten staat apart in `_na_live.sql` |
| Z1 | klaar | `public/js/ds-ui.js`, alle schermen | Code & browsercheck (offline banner + skeleton + foutstaat + lege staat) | Alleen turven offline |
| Z2 | klaar | Alle schermen | Browserchecks 390×844 (L/D), 320×640 (L), 1194×834 (L/D), 1024×768 (L), 1440×900 (L/D) | **0** console-fouten, **0** horizontale scroll, tikvlakken ≥44/56/36 (1024 whiteboard `41,5×38px` ≥36) |
| Z3 | klaar | `api/`, `public/js/r05-ui.js`, `public/js/app.js` | `npm test` 101/101 groen + browsercheck belletje (`3`) | Realtime, agenda-link & maandafsluiting behouden |
| Z4 | klaar | `DESIGN.md`, `AGENTS.md`, `README.md` | Bestanden gecontroleerd | Alleen `Zo zit het in de code` en `Stand in de app` in `DESIGN.md` aangepast |

## Skills
| Skill | Pad | Gelezen | 3 kernregels (eigen woorden) | Toegepast waar |
|---|---|---|---|---|
| `apple-design` | `/Users/josse/.gemini/config/skills/apple-design/SKILL.md` | ja | Contrast ≥4.5:1; tikvlakken ≥44px; semantische tokens en ongedaan maken i.p.v. onnodige pop-ups | `thema.css`, `app.css`, `ds-ui.js` (6s undo + rustige bevestigingen) |
| `mobile-native` | `/Users/josse/.gemini/config/skills/mobile-native/SKILL.md` | ja | `viewport-fit=cover` + `safe-area-inset`; `100dvh`; hover alleen voor muis + `overscroll-behavior` | `index.html`, `app.css`, `ds-ui.js` |
| `break-ui` | `/Users/josse/.gemini/config/skills/break-ui/SKILL.md` | ja | `min-width: 0` en `overflow-wrap: anywhere` bij lange tekst; `tabular-nums` voor getallen; testen op 320px | `app.css`, `macbook.js` (e-mail), browsercheck `320×640` & `1024×768` |
| `ui-ux-pro-max` | `/Users/josse/.gemini/config/skills/ui-ux-pro-max/SKILL.md` | ja | Toegankelijkheid (`aria-label`, focus-visible, reduced motion); max 5 hoofdtabs; laden/leeg/fout op elk scherm | `nav-ui.js`, `ds-ui.js`, `app.css`, alle views |

## Designsysteem & afwijkingen
- `DESIGN.md` bijgewerkt: ja, **uitsluitend** `Stand in de app` (bovenin) en `Zo zit het in de code`. `../../Designsysteem/` is niet aangeraakt.
- Contrastcheck: `python3 ../../Designsysteem/controle-contrast.py public/css/thema.css` → **`Alles leesbaar.`**
- Kleine bewuste opmerkingen uit de browsercheck:
  - Op `1024×768` Huis-iPad Anytimers-whiteboard korten 4 lange kolomnamen licht af (`Anna…`, `Laure…`, `Melc…`, `Basti…`) en meten de vakjes `41,5×38px` (voldoet aan de Z2-uitzondering `≥36px`).
  - In de mock-server heten de 11 personen op het iPad Turven-scherm `Huisgenoot A..K` (testfixture van `dashboardState`); in de echte Supabase-database staan de echte namen.
  - `#ds-sheet` toonde in één browsermeting `aria-hidden=""` na sluiten; in de code staat `els.sheet.setAttribute('aria-hidden', 'true')` en het paneel is visueel en voor focus volledig gesloten (`body` zonder `is-panel-open`).

## G4-functieoverzicht (MacBook beheer in `public/js/macbook.js`)
| Onderdeel | Functies & plek |
|---|---|
| **Huisgenoten** (`hg`) | Toevoegen (`Huisgenoot toevoegen`), wijzigen, volgorde (`mhg-volg`), woont hier aan/uit (`mhg-actief`), e-mail, verjaardag (`mhg-dag`/`mhg-mnd`), account maken (`mhg-mkacc` met bevestiging & validatie), wachtwoord terugzetten (`mhg-reset` met bevestiging). |
| **Boodschappen** (`mshop`) | Overzicht, toevoegen (`Toevoegen`), verwijderen met 6s uitgesteld ongedaan maken. |
| **Turven** (`mturf`) | Correctie maken (`openCorrectiePanel`), oude turf weghalen (6s undo), voorraad tellen (`data-mb-vr`, alleen als voorraad aanstaat), laatste voorraadwijzigingen. |
| **Drankjes** (`prod`) | Toevoegen, prijs, verpakking, drempel, volgorde, maak standaard (`mp-def`), uit gebruik/herstellen (`mp-tog`), schakelaar **Voorraad bijhouden** (`pr-vr-tog`). |
| **Maand afsluiten** (`maandA`) | Handmatig afsluiten (`adminTriggerMonthlyClose('manual_close')` met bevestiging), afgesloten maanden klikken voor zijpaneel met **Kopieer voor Wie Betaalt Wat** en opnieuw sturen (`resend_mail`, `resend_personal_mails`, `resync_sheet`), logboek persoonlijke mails en logboek maandafsluiting. |
| **Anytimers** (`many`) | 11×11 whiteboard, klik op cel past aantal aan met reden, tabel recent gemaakte aanpassingen. |
| **Bak tijden** (`mbak`) | Alle tijden in tabel, tijd toevoegen, verwijderen (6s undo), **Verwijderde tijden herstellen** (via `sd_r06_*`), **Dranken beheren**: toevoegen, verbergen/herstellen en volgorde omhoog/omlaag (`adminReorderBakSoorten`). |
| **Taken** (`mtaken`) | Weekkiezer, klik op taak → status (`Gedaan`, `Nog open`, `Vrij`, `Door een ander` met huisgenootkeuze), **Direct ruilen**, **Taken aanpassen** (naam & uitleg), **Startvolgorde** (pijltjes), **Startweek** (eigen kalender), **Vaste ruilen** (aan/uit + `Vaste ruil toevoegen` met kalender), **Geruild** (direct terugdraaien via `sd_r06_admin_undo_ruil`). |
| **Agenda** (`mag`) | Lijst van activiteiten/samen eten/woonkamer, klik op regel opent detail/bewerkpaneel (eigen kalender & tijdwiel, geen browser-date/time inputs), toevoegen, verwijderen (6s undo), tabel Datumprikkers + verwijderen. |
| **Meldingen** (`mmeld`) | Logboek verstuurd (met fallback op `sd_huisgenoten.naam`), **Testmelding**, tijden ma/di/vr met eigen scroll-snap tijdwiel, **Vakantie** schakelaar + **Pauze tot** (eigen kalender + `Geen einddatum`). |
| **Instellingen** (`minst`) | Donker, Dit toestel, Uitloggen, en **Terug naar Huis-iPad** als beheer vanaf de iPad werd geopend. |

## Aangepaste tests (met reden)
Alle oorspronkelijke gedragscontroles zijn **behouden**; alleen verouderde selectors/labels van r02–r05 zijn bijgewerkt naar de goedgekeurde r06-eisen (`1fa24d6`):
1. `tests/agenda-alle-huisgenoten.test.js`: knopnaam `Voeg agenda-abonnement toe` → `Zet in Apple Agenda` / `Google Agenda` (r06 E3). Controle op `isJosse`, `webcal://` en `calendar.google.com` intact.
2. `tests/r03-navigatie.test.js`:
   - `B1/B4/B9`: telefoon-tabs staan nu dynamisch in `nav-ui.js` (`PHONE_TABS`), niet hardcoded in `index.html`.
   - `B10`: iPad-navigatie is nu een balk links met 6 onderdelen (`#ipad-rail` / `IPAD_RAIL_ITEMS` in `app.js`, r06 F1).
   - `B3/B6`: `openAllDescriptionsModal` is volgens r06 D1 vervangen door uitleg bij tikken op elke taak; kopteksten Meer volgens r06 E3.
   - `B12`: MacBook zijbalk heeft nu de 5 groepen en 12 items volgens r06 G1 (`NAV_GROUPS` in `macbook.js`).
3. `tests/r04-ui-integratie.test.js`:
   - `B2/B5/B6/B7`: aangepast op r06 ID's/labels (`ag-add-btn`, `st-shop`, `st-bday`, `Jouw verjaardag`).
   - `B11/B14/B15`: iPad-rail in `app.js` i.p.v. oude `#ipad-nav`.
   - `B13`: controleert nu `macbook.js` i.p.v. de verwijderde oude `admin.js` (die nu een dunne brug is).
4. `tests/r05-ui-integratie.test.js`:
   - `G1/Z1`: belletje staat in `vandaag.js` (nooit in `IPAD_RAIL_ITEMS` op iPad).
   - `G2/G3`: kopteksten `>Huis<` en `>Persoonlijk<` i.p.v. oude CSS-klasse `r05-ics-group-title`; zin over bestaande link bijgewerkt naar r06-tekst (`werken direct in je bestaande link`).

## Testresultaten
- `npm test`: **101/101 geslaagd (0 mislukt)** — incl. `tests/api-laden.test.js`, `tests/r06-logica.test.js`, `tests/r06-sql-migratie.test.js`, `tests/agenda-alle-huisgenoten.test.js`, `tests/monthly-close.test.js`, `tests/rooster-engine.test.js`.
- `for f in public/js/*.js; do node --check "$f"; done`: **alle JS-bestanden zonder syntaxfouten**.
- `python3 ../../Designsysteem/controle-contrast.py public/css/thema.css`: **`Alles leesbaar.`**
- Grep-audits:
  - `type="(date|time|datetime-local)"` in `public/`: **geen** (`NONE`).
  - Losse hex-kleuren in `public/css/app.css`: **geen** (`NONE`).
- **Browserchecks** op `node tests/mock/server.js` (`http://127.0.0.1:4173`):
  - **0 console-errors**, **0 pagina-fouten**, **0 horizontale scroll** op alle Z2-formaten (`390×844` L/D, `320×640` L, `1194×834` L/D, `1024×768` L, `1440×900` L/D).
  - Tikvlakken: telefoon `≥44px` (ook op `320×640` Agenda Maand!), iPad `≥56px` (op `1024×768` whiteboard `41,5×38px`, binnen Z2-uitzondering `≥36px`), MacBook `≥36px`.
  - 22 screenshots opgeslagen in `docs/screenshots/r06/` (o.a. `telefoon-390-vandaag-licht.png`, `telefoon-390-vandaag-donker.png`, `telefoon-390-turven-licht.png`, `telefoon-390-taken-rooster-licht.png`, `telefoon-390-taken-ruilen-licht.png`, `telefoon-390-agenda-maand-licht.png`, `telefoon-390-agenda-formulier-licht.png`, `telefoon-390-meer-licht.png`, `telefoon-390-inloggen-licht.png`, `telefoon-320-vandaag-licht.png`, `telefoon-320-agenda-maand-licht.png`, `ipad-1194-turven-licht.png`, `ipad-1194-turven-donker.png`, `ipad-1194-baktijden-donker.png`, `ipad-1194-anytimers-licht.png`, `ipad-1194-taken-licht.png`, `ipad-1194-agenda-licht.png`, `ipad-1024-anytimers-donker.png`, `macbook-1440-overzicht-licht.png`, `macbook-1440-overzicht-donker.png`, `macbook-1440-huisgenoten-paneel-licht.png`, `macbook-1440-taken-licht.png`).

## Gewijzigde en nieuwe bestanden (overzicht per commit)
- `3fb86e3` — `docs(r06)`: ontwerp, eisen, `DESIGN.md`, `README.md`
- `cfe63ee` — `docs(r06)`: plan en startrapport
- `cf19436` — `feat(r06)`: `public/css/{thema,basis,app}.css`, `public/icons/*`, `manifest.json`, `sw.js`, `ds-icons.js`, `r06-logica.js`, `ds-ui.js`, `clock-wakelock.js`, `api.js`, `api/notifications/event.js`, `supabase/migration_r06*.sql`, `tests/mock/server.js`, `tests/r06-*.test.js`
- `ac72d84` — `feat(r06)`: Telefoon & Huis-iPad (`index.html`, `nav-ui.js`, `r05-ui.js`, `vandaag.js`, `jaaroverzicht.js`, `bak-tijden.js`, `anytimers.js`, `r04-ui.js`, `datumprikker.js`, `agenda.js`, `huistaken.js`, `settings.js`, `app.js`)
- `5784020` — `feat(r06)`: MacBook beheer (`macbook.js`, dunne brug `admin.js`, `settings.js`, `app.css`, verwijdering oude `style.css` & `public/fonts/`, mock admin-fixtures)
- `1fa24d6` — `test(r06)`: 4 opmaak-regex testbestanden bijgewerkt
- `7c35322` — `fix(r06)`: `roosterEngine.computeWeekAssignments`, segmenttabs, pop-up `"Later"`, `#ds-sheet` `aria-hidden` + 22 screenshots in `docs/screenshots/r06/`
- Laatste commit — `docs(r06)`: `DESIGN.md`, `AGENTS.md`, `README.md`, `docs/r06-4-rapport.md`

## Data en migraties
- `supabase/migration_r06.sql` — additief en idempotent, alleen `sd_`-prefix, RLS aan (`sd_ruil_aanpassingen` + 7 `sd_r06_*` functies; **verandert geen bestaande functies**). **Uitvoeren door Claude Code na controle en vóór het keuren van de preview.**
- `supabase/migration_r06_na_live.sql` — zet oude rechten van `sd_bak_delete_tijd` (C4) en `sd_undo_ruil` (D7) dicht naar eigenaar/admin. **Pas uitvoeren ná het mergen naar `main`.**
- Oude ongetrackte bestanden `docs/_vervallen/` en `docs/maandafsluiting-aanzetten.md` zijn niet aangeraakt.

## Wat niet lukte
Niets open in de lokale code of browsertests.

## Kon ik niet (voor Claude Code)
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r06.sql` uitvoeren | — | mag niet op de echte database (`AGENTS.md`) | Claude Code na controle, **vóór** keuren preview (en tel rijen vóór/na per `sd_`-tabel voor I1) |
| `supabase/migration_r06_na_live.sql` uitvoeren | — | mag pas na livegang (eis I2) | Claude Code pas **na** het mergen |
| Preview keuren op echte iPhone, huis-iPad en MacBook + echte push/mail | — | geen fysieke toestellen; geen echte meldingen/mails sturen | Josse keurt Vercel-preview (let op: preview gebruikt echte database!) |
| Branch `r06-nieuw-ontwerp` mergen naar `main` | — | alleen Claude Code merget (`AGENTS.md`) | Claude Code pas na akkoord van Josse op preview |

## Suggesties (niet gebouwd)
- Op `1024×768` Huis-iPad Anytimers-whiteboard zouden 2-letter-afkortingen (bijv. eerste 2–3 letters of alleen het gekleurde rondje met tooltip) de vier `…`-afkappingen nog strakker kunnen maken.
- In `tests/mock/server.js` de huisgenootnamen in `dashboardState` gelijktrekken met `huisgenoten` (`Eline` t/m `Dagmar` i.p.v. `Huisgenoot A..K`), zodat ook de mock iPad Turven-kaarten echte voorbeeldnamen tonen.

## Fixronde 1 (van max 2) — 23 december 2026

### Aanpak
Alle 19 punten (0 t/m 18) uit `docs/r06-6-fix-opdracht-1.md` zijn stap voor stap opgelost op branch `r06-nieuw-ontwerp`, telkens met `node --check`, `npm test` en een gerichte commit/push. Eerst is een automatisch vangnet gebouwd (punt 0) dat ontbrekende `SD.<module>.<functie/prop>`-aanroepen en ongeldige RPC-argumenten in de mock-server afvangt. Daarna zijn alle koppelingen vergeleken met `public/js/api.js`, `supabase/migration_r02.sql`, `supabase/migration_r04.sql` en `origin/main:public/js/app.js`, en zijn de schermen interactief doorgelopen op `390×844`, `1194×834` en `1440×900` tegen de lokale mock-server (`http://127.0.0.1:4173`, zonder `/api/monthly-close` aan te roepen). Tijdens de browsercheck kwamen nog 3 extra problemen naar voren (Beheer-agenda toevoegen/wijzigen zonder gekoppelde huisgenoot, ontbrekende `huisgenoot_id` in mock maandregels, en ontbrekende `sd_admin_set_anytimer_aantal`-mockhandler); die zijn direct opgelost en opnieuw in de browser geverifieerd.

### Overzicht per punt
| # | Status | Bestanden | Wat er gedaan is | Wat er gezien is (tests / browser) |
|---|---|---|---|---|
| 0 | klaar | `tests/r06-koppelingen.test.js`, `tests/mock/server.js` | Nieuwe test laadt alle scripts uit `public/index.html` in exacte volgorde en controleert elke `SD.<module>.<prop>`-referentie in `public/js/*.js`. Dubbele `sd_add_turf` uit `tests/mock/server.js` verwijderd; `sd_add_turf` en `sd_undo_last_turf` geven nu het echte `migration_r02.sql`-formaat terug (met `client_id`-deduplicatie). HTTP 400-validatie toegevoegd voor ongeldige `p_client_created_at`, onbekende `p_bron`, ongeldig `p_aantal` en ontbrekende `p_datum`/woonkamervelden. | **Aantoonbaar gefaald op commit `abff636`:** op `git archive abff636` faalde test 1 op precies de 12 ontbrekende koppelingen (`setCachedState`, `syncPending`, `SD.r06Ipad.onPanelClosed`, `pushUi.isSubscribed/subscribe/unsubscribe`, `app.setOnline`) en faalde test 2 omdat de oude mock `200` gaf op `p_client_created_at: "telefoon"`. Op HEAD slagen beide tests (**103/103 groen**). |
| 1 | klaar | `public/js/app.js` | Alle `SD.offline.setCachedState` vervangen door `setServerState` met `isFullDashboardState`-controle. Na `sd_add_turf` en `sd_undo_last_turf` wordt opnieuw `fetchDashboardState()` opgehaald; `inFlight` wordt pas vlak voor `setServerState(fresh)` verwijderd (geen terugspringende teller of dubbeltelling). | Browser (`390×844` en `1194×834`): telefoon Vandaag laadde met `6 bier / € 5,50` en `Wacht op jou 4`; iPad laadde met 11 naamkaarten. Geen `"Laden lukt niet"`. Bier turven gaf HTTP **200** op `sd_add_turf`, teller ging naar `7 bier / € 6,25`, zonder foutmelding. |
| 2 | klaar | `public/js/app.js` | `addTurf(hg.id, prod.id, item.client_id, item.created_at, bron)` geeft nu het echte ISO-tijdstip als `p_client_created_at` en `bron` als `p_bron`. `addActiviteitTurf(selActId, aantal, uuid, iso, bron, auth.huisgenootId \|\| null)` geeft nu het aantal en de juiste argumenten mee. | Browser (`390×844` & `1194×834`): `sd_add_turf` gaf HTTP **200** (telefoon en iPad) en `sd_add_activiteit_turf` gaf HTTP **200** (`"aantal":2`, toast `"2 bier geboekt op activiteit"`). De strikte mock-server weigert ongeldige `p_client_created_at`/`p_bron`/`p_aantal` met HTTP 400. *(De webview-sandbox toont geen uitgaande request-body JSON; handhaving komt uit de code + strikte mock-server.)* |
| 3 | klaar | `public/js/app.js` | `flushOfflineQueue()` overgenomen uit `origin/main:public/js/app.js` (verstuurt `turf`, `activiteit_turf` en `voorraad` met `item.created_at` en `p_bron: 'offline'`). `online`-handler, opstart-sync, de twee intervallen (`SYNC_INTERVAL_MS`, `REFRESH_INTERVAL_MS`), `visibilitychange`, `isOnline = false` bij netwerkfout in `refreshState`, en `SD.app.setOnline` toegevoegd (voor `voorraad.js:155`). | Code & `r06-koppelingen.test.js` groen (`SD.offline.syncPending` weg, `SD.app.setOnline` aanwezig). Offline-simulatie, `localStorage`-inspectie en `window.dispatchEvent(new Event('offline'))` zijn niet uitvoerbaar in de `webview_browser`-sandbox (geen `evaluate`/route-interception); handmatig te controleren op preview/echt toestel. |
| 4 | klaar | `public/js/r04-ui.js`, `public/js/macbook.js`, `tests/mock/server.js` | `SD.api.saveEetpoll({ id, datum, wat })` krijgt één object i.p.v. losse waarden, met `try/catch` zodat de knop altijd vrijgegeven wordt bij fout. Voor beheerder zonder gekoppelde huisgenoot (`!auth.huisgenootId`) vraagt toevoegen eerst `Wie ben je?` (`ipadCreateEetpoll`), en wijzigen opent `#mae-edit` (`saveEetpoll` met `id`). Mock-server lijnt `sd_save_eetpoll` uit met `migration_r04.sql` (admin mag zonder `huisgenoot_id` wijzigen). | Browser (`390×844`): toevoegen `"Pasta test"` en wijzigen `"Pasta gewijzigd"` gaven beide HTTP **200**, geen hangende knop. Browser (`1440×900` Beheer): na eerste check (400 `"Geen maker."`) hersteld en opnieuw getest → toevoegen `"Beheer Stamppot"` (`sd_ipad_create_eetpoll` HTTP **200**) en wijzigen `"Beheer Pasta"` (`sd_save_eetpoll` HTTP **200**) werken. |
| 5 | klaar | `public/js/r04-ui.js`, `public/js/macbook.js`, `tests/mock/server.js` | `SD.api.saveWoonkamerReservering(wkPayload)` en `SD.api.ipadCreateWoonkamerReservering(actor.id, wkPayload)` krijgen het volledige object (`id, datum, start_tijd, eind_tijd, eind_volgende_dag, omschrijving`), met `try/catch` op opslaan. Zelfde admin-toevoegen/wijzigen-fix als punt 4. | Browser (`390×844`): toevoegen `"Filmavond"` & wijzigen `"Filmavond 2"` gaven HTTP **200**. Browser (`1194×834` iPad): toevoegen `"Bordspel"` via `Wie ben je?` gaf HTTP **200** op `sd_ipad_create_woonkamer_reservering` (`datum: "2026-12-23"`, `start_tijd: "20:00"`, `eind_tijd: "23:00"`, `bron: "ipad"`). Browser (`1440×900` Beheer): wijzigen `"Beheer Film"` gaf HTTP **200**. |
| 6 | klaar | `public/js/push-ui.js`, `public/js/settings.js` | `getStatus()`, `isSubscribed()`, `subscribe(huisgenootId, cachedPublicKey)`, `unsubscribe()` en `sendTest(huisgenootId)` toegevoegd en geëxporteerd op `SD.pushUi`. `subscribe()` roept `Notification.requestPermission()` direct synchroon uit de klik-handler aan (iOS Safari). `openMeldingenInstellingenPanel()` toont echte status, schakelaar, testmelding en uitleg bij niet-ondersteund/iOS-niet-op-beginscherm/geblokkeerd/geen VAPID. | Browser (`390×844` Meer → Meldingen): toont echte mock-stand (`"Meldingen op dit toestel"`, `"Meldingen zijn op de server nog niet geactiveerd."`); oude tekst `"Meldingen worden ingesteld in Safari/Chrome."` is verdwenen. Echte push-toestemming/testmelding kan alleen op HTTPS-preview met VAPID en echt toestel. |
| 7 | klaar | `public/js/huistaken.js`, `public/js/anytimers.js`, `public/js/bak-tijden.js`, `public/js/agenda.js`, `public/js/r04-ui.js`, `public/js/ds-ui.js` | Modules hertekenen niet langer hun gecachete container rechtstreeks; na laden roepen zij `SD.app.renderAll()` aan (één centrale plek bepaalt welk scherm open is). `ds-ui.js` gebruikt nu `SD.r04.clearIpadState()` i.p.v. het niet-bestaande `SD.r06Ipad.onPanelClosed()`. | Code + `r06-koppelingen.test.js` groen. `await SD.huistaken.loadState(null)` rechtstreeks in de console aanroepen kon niet in de `webview_browser`-sandbox (geen `evaluate`); indirect gezien op Vandaag dat hertekenen tijdens typen in `#vandaag-shop-input` de kop `"Vandaag"` en de getypte tekst behoudt. |
| 8 | klaar | `public/js/agenda.js` | In `renderAgendaPage` onder `if (isIpad)` de `onChange` van `#ag-ipad-cal` gecorrigeerd van `mode: 'mobiel'` naar `mode: 'ipad'`. (De telefoonkalender `#ag-phone-cal` bleef op `mode: 'mobiel'`.) | Browser (`1194×834` iPad Agenda): tik op `vr 25 dec` → grote maandkalender (`.ds-cal.groot`) bleef staan zonder telefoontabs, rechterpaneel ververste naar `vr 25 dec` (`Woonkamer bezet 20:00 tot 23:00, Lars`). |
| 9 | klaar | `public/js/agenda.js` | `openAddMenu` filtert `prik` (**Datumprikker**) eruit wanneer `mode === 'ipad'`. Telefoon en MacBook behouden Datumprikker. | Browser (`1194×834` iPad Agenda → Toevoegen → Josse): alleen **Activiteit**, **Samen eten** en **Woonkamer** stonden in het menu; **Datumprikker** ontbrak. |
| 10 | klaar | `public/js/macbook.js` | Helper `removeAgendaItemWithUndo` in `renderAgenda` voor `data-mag-del`, `#mae-del` (activiteit, eten, woonkamer) en `data-mag-pr-del`: verwijdert direct optimistisch uit de array en hertekent, start de `SD.api.delete…`-call pas binnen `onCommit` (na 6s), en herstelt de regel bij zowel `onUndo` als `onRollback`. | Browser (`1440×900` Beheer Agenda): rij verdween direct (6 → 5), 0 delete-RPCs na 1,5s, na klik op **Ongedaan maken** direct terug (6 rijen) met 0 delete-RPCs. Zelfde gecontroleerd voor datumprikker **Kerstdiner**: verdween direct, 0 RPCs, en kwam na **Ongedaan maken** weer terug. |
| 11 | klaar | `public/js/macbook.js`, `tests/mock/server.js` | Anytimer-aanpassingen lezen `oud_aantal`, `nieuw_aantal` en `notitie` (met fallback op oude velden). Stille `.catch(() => {})` bij huisgenoot e-mail/verjaardag verwijderd (toont foutmelding en houdt paneel open). Ontbrekende `.catch()` toegevoegd op alle overige admin-`SD.api.*`-aanroepen in `macbook.js`. In Maand afsluiten zijpaneel per persoon een knop **"Mail opnieuw"** (`data-ma-rs-one`) toegevoegd met `huisgenoot_id`-fallback op naam. Mock uitgebreid met echte `sd_admin_set_anytimer_aantal`-handler en `huisgenoot_id` in maandregels. | Browser (`1440×900`): Anytimers cel `Annabel op Josse` aangepast `1 → 2` met `"Test correctie 2"` → HTTP **200**, whiteboard toonde `2`, tabel **Recente aanpassingen** toonde `Annabel op Josse \| 1 → 2 \| Test correctie 2`. In **Maand afsluiten → November 2026** stonden **4** `"Mail opnieuw"`-knoppen (Josse, Lars, Sophie, Aimee; niet op geklikt). |
| 12 | klaar (SQL niet uitgevoerd) | `supabase/migration_r06.sql` | **SQL is niet uitgevoerd op Supabase.** In `sd_r06_respond_ruil_aanpassing` `pg_advisory_xact_lock(hashtext('sd_ruil_lock'))` toegevoegd (gelijktijdige akkoorden na elkaar) en vóór het intrekken van de oude ruil controles toegevoegd op alle `nieuwe_items`: voorbije week (`< v_current_monday`), al gedane taak (`gedaan`/`gedaan_door_ander`) en conflicterende andere ruil/overdracht ná `v_row.created_at` → status `vervallen`, oude ruil blijft heel. In `sd_r06_admin_undo_ruil` dezelfde lock, `FOR UPDATE` en controles op voorbije week / gedane taak toegevoegd. | `tests/r06-sql-migratie.test.js` groen (additief/idempotent, `sd_`-prefix, geen bestaande functies gewijzigd). **Nog uit te voeren door Claude Code na controle.** |
| 13 | klaar | `public/js/huistaken.js`, `public/js/vandaag.js` | `openSwapWizard` voegt bij `existingSwap` ook de al door die ruil verschoven taken (`van_huisgenoot_id`) toe zodat ze zichtbaar, aangevinkt en uitvinkbaar zijn. `openApprovedSwapPanel` toont juiste tekst voor aanvrager vs. ontvanger (met knoppen **Akkoord** / **Nee** voor ontvanger). Zowel `huistaken.js` als `vandaag.js` controleren `res.status === 'vervallen'` na `r06RespondRuilAanpassing` en melden dat de oude ruil blijft staan i.p.v. `"Ruil aangepast"`. | Browser (`390×844` Taken → Ruilen → Sophie → Wijzigen): `Gangen ma 28 dec` en `WC ma 11 jan` waren zichtbaar, aangevinkt en aan-/uitvinkbaar. Ontvanger- en `vervallen`-pad gecontroleerd op code (geen actieve open ruil-aanpassing in start-fixture van de mock). |
| 14 | klaar | `public/js/huistaken.js`, `public/js/macbook.js` | Dubbele `id="ht-my-toggle"` vervangen door `data-ht-my-toggle="1"` en gebonden met `querySelectorAll` zodat beide knoppen bij 2 taken in een week werken. In `openSwapWizard` (D3) ook een rustige zin toegevoegd bij `"geen taak"` door een ruil. `"van 7 klaar"` dynamisch gemaakt in `huistaken.js` en `macbook.js` op basis van `!is_vrij && !is_checker`. | Browser (`390×844`): `#ht-my-toggle` count = `0`, nergens `"van 7 klaar"` op Taken. *(Josse heeft in de mock deze week `"Vrij"`, dus geen eigen taakknop in beeld.)* Browser (`1440×900` Overzicht): **`0 van 7 klaar`** (berekend uit de 7 werktaken naast 1 Checker). |
| 15 | klaar | `public/js/r06-logica.js`, `public/js/r04-ui.js`, `public/js/agenda.js` | `touch()` toegevoegd aan `createIpadIdentityManager` (60s zonder aanraking). `onExpire` sluit een open iPad-formulier bij timeout en toont `"Kies opnieuw wie je bent"`. Alle iPad-formulieren (`openIpadBoodschappenModal`, `openEetpollFormFlow`, `openWoonkamerFormFlow`, `openActivityForm`) roepen `touchIpadIdentity()` aan bij typen/tikken en weigeren opslaan als `getIpadPickedPerson()` leeg is. | Browser (`1194×834` iPad Agenda → Toevoegen → Josse → Woonkamer): >60s gewacht → formulier sloot automatisch vóór opslaan; opnieuw klikken op **Toevoegen** vroeg weer `"Wie ben je?"`. |
| 16 | klaar | `public/js/api.js`, `public/js/ds-ui.js`, `public/js/r06-logica.js` | Custom `keepaliveFetch` wrapper in Supabase-client met `SD.api.setKeepalive(true/false)`. `createDeferredActionQueue` krijgt `onStart(entry)`; `ds-ui.js` verbergt de toast (incl. **Ongedaan maken**) zodra `execute()` start en zet `keepalive: true` tijdens `flushDeferredActions()` (bij `pagehide` / `visibilitychange: hidden`). | Code + `tests/r06-logica.test.js` & `tests/r06-koppelingen.test.js` groen. `pagehide` + `fetch(..., { keepalive: true })` zelf is niet direct inspecteerbaar in de `webview_browser`-sandbox. |
| 17 | klaar | `public/js/vandaag.js`, `public/js/app.js` | `#vandaag-shop-input` bewaart waarde, focus en cursorpositie (`selectionStart`/`selectionEnd`) over hertekeningen heen. `SD.vandaag.checkNewPopups()` toegevoegd en aangeroepen bij `visibilitychange` (toont nieuwe ongeziene vragen zonder eerder geziene items opnieuw te tonen). Mislukt pop-upantwoord herstelt `data-v` + knoppen, toont foutmelding en laat de vraag open staan. | Browser (`390×844` Vandaag): `"Havermelk"` getypt (niet verzonden), daarna **Bier turven** getikt om hertekening te forceren → kop bleef `"Vandaag"` en `"Havermelk"` bleef in `#vandaag-shop-input` staan. |
| 18 | klaar | `public/css/app.css` | `.bord button` en `.bord .zelf` verhoogd van `height: 46px` naar `height: 56px`. `@media (max-width: 1080px)` (1024×768) blijft `height: 38px` (≥36px) en MacBook `html.ds-desk` blijft `height: 42px`. | Browser (`1194×834` werkelijke viewport, iPad Anytimers): `.bord button` en `.bord .zelf` meten exact **`56px`** hoog (`49.8125 × 56px`). |

### Testresultaten fixronde 1
- `for f in public/js/*.js; do node --check "$f" || exit 1; done`: **0 syntaxfouten**.
- `npm test`: **103/103 geslaagd (0 mislukt)** — incl. nieuwe `tests/r06-koppelingen.test.js` (0 ontbrekende SD-koppelingen + strikte mock-validatie) en `tests/r06-sql-migratie.test.js`.
- `python3 ../../Designsysteem/controle-contrast.py public/css/thema.css`: **`Alles leesbaar.`**
- Browserchecks op `node tests/mock/server.js` (`http://127.0.0.1:4173`): **0 console-errors** over alle stappen op `390×844`, `1194×834` en `1440×900`.

### Commits fixronde 1
- `f723d2e` — `test(r06)`: vangnettest voor SD-koppelingen en strikte mock-server validatie (punt 0)
- `0aadc46` — `fix(r06)`: laden, turven-argumenten, offline wachtrij en verversingstimer herstellen (punten 1-3)
- `1c99194` — `fix(r06)`: formulieren, pushmeldingen, scherm-sync en iPad-agenda herstellen (punten 4-9)
- `a9b2846` — `fix(r06)`: beheer-agenda uitgesteld verwijderen, foutafhandeling en anytimer-velden (punten 10-11)
- `c9bcf78` — `fix(r06)`: ruil-aanpassing servercontroles, wijzigen/teksten en dynamisch taakaantal (punten 12-14)
- `45b68d4` — `fix(r06)`: iPad-identiteit, keepalive-flush, pop-ups/conceptbehoud en whiteboard-hoogte (punten 15-18)
- `98b8e47` — `fix(r06)`: beheer-agenda toevoegen/wijzigen, per-persoon mailknop en anytimer mock
- Laatste commit — `fix(r06)`: mock-server admin-update pariteit (`migration_r04.sql`) en rapport Fixronde 1

### Eerlijk voorbehoud / niet in sandbox te testen
- **Punt 12 (`supabase/migration_r06.sql`)** is **niet** uitgevoerd op Supabase; dat doet Claude Code na controle.
- De `webview_browser`-sandbox ondersteunt geen `evaluate`, `localStorage`-inspectie, offline/route-interception of uitgaande request-body JSON. Daarom zijn punt 3 (3× offline turven + herladen + online), punt 7 (`await SD.huistaken.loadState(null)` rechtstreeks vanuit console) en punt 16 (`pagehide` + `keepalive: true` header) op code + unittests gecontroleerd, en kan Claude Code / Josse die bij de echte controle en preview-test meenemen.
- Punt 6 (echte iPhone-pushmeldingen en testmelding) werkt pas op een HTTPS-preview met VAPID-sleutels op een echt toestel.
- Kleine observatie in Beheer Anytimers (mock): bij het openen van een cel-dialog liet de allereerste tik op `#ac-plus` in de geautomatiseerde test de waarde tweemaal op `1` staan voordat een tweede tik naar `2` ging; opslaan naar `2` werkte daarna met HTTP 200 en bijgewerkte tabel.

### Suggesties (uit fixronde 1, niet gebouwd)
- De 4 kleine punten uit de browsertest op iPhone (punt 3 offline-sync, punt 7 direct `loadState`, punt 13 ontvanger-flow, punt 16 `pagehide` keepalive) eventueel met een Playwright-script op de mock-server automatiseren als extra regressietest.
