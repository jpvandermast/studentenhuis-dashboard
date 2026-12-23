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
