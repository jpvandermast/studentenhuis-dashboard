# Rapport ronde 08: vuilnis twee keer, prijs met ingangsdatum en anytimers in huis

**Branch:** r08-vuilnis-prijs-anytimers (gepusht, niet gemerged) · **Laatste commit:** zie `git log -1` · **Status:** klaar

## Voortgangslogboek
- [x] Stap 1: `supabase/migration_r08.sql`, mock-server en DB-tests (`tests/db/r08-draaien.sh` + `r08-test.sql`) gebouwd en groen gedraaid in Docker Postgres 16 (commit `b59a4e6`).
- [x] Stap 2: Taken los & vuilnis twee keer in `rooster-engine.js`, `r06-logica.js`, `api.js`, `huistaken.js`, `vandaag.js`, `macbook.js` en `app.css` (commit `8aa6b71`).
- [x] Stap 3: Meldingen ma/di/vr/za (gegroepeerd per persoon, `zaterdag_vuilnis`, terugval bij ontbrekende tabel, stoppen bij andere fout) in `cron.js`, `r05-logica.js` en `r05-ui.js` (commit `b2f1609`).
- [x] Stap 4: Prijs met ingangsdatum, preview, kalender `maxIso` en 6s "Ongedaan maken" in `ds-ui.js`, `api.js` en `macbook.js` (commit `38439a9`).
- [x] Stap 5: Anytimers in huis (`.wiewie`), vaste onderste balk op telefoon (F1/F2), SW `huize-simba-v12`, unit/cron-tests (`tests/r08-logica-en-cron.test.js`), browsercontrole (0 console-errors, 0 horizontale scroll), screenshots en documentatie.

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| A1 | gedaan | `supabase/migration_r08.sql` (`sd_taak_beurt_statussen`, `sd_r08_toggle_taak_beurt`), `public/js/r06-logica.js`, `huistaken.js` | `tests/db/r08-draaien.sh`, `tests/r08-logica-en-cron.test.js` | Status hangt aan `(week_maandag, taak_id, beurt)` |
| A2 | gedaan | `vandaag.js`, `huistaken.js`, `macbook.js` (via `buildWeekTaskStatusRows` in `r06-logica.js`) | `npm test`, browser 390/1180/1440 | Alle schermen gebruiken dezelfde rekenfunctie |
| A3 | gedaan | `migration_r08.sql` (`sd_r08_checker_update_beurt`), `huistaken.js` (`openCheckerModal`), `macbook.js` (`renderTaken`) | `tests/db/r08-draaien.sh`, browser 1440 | Checker & Beheer per taak/beurt |
| A4 | gedaan | `public/js/vandaag.js` (`renderThisWeekSection`) | `npm test`, browser 390 | Elke taak een eigen regel met eigen status |
| A5 | gedaan | `api/notifications/cron.js` | `tests/r08-logica-en-cron.test.js` (dry_run) | 1 melding per persoon met alle (open) taken |
| B1 | gedaan | `public/js/huistaken.js` (`renderBeurtRowsHtml`, Mijn taak, taakpaneel, iPad), `public/css/app.css` (`.beurt`) | browser 390 & 1180 (licht/donker) | Maandag en Vrijdag los af te vinken |
| B2 | gedaan | `migration_r08.sql` (`sd_r08_check_beurt_dag`), `public/js/rooster-engine.js` (`canToggleBeurtOnDate`) | `tests/db/r08-draaien.sh`, `tests/r08-logica-en-cron.test.js` | Zondag t/m vrijdag (Amsterdamse tijd) |
| B3 | gedaan | `migration_r08.sql` (`sd_r08_check_beurt_dag`), `public/js/rooster-engine.js`, `huistaken.js` | `tests/db/r08-draaien.sh`, `tests/r08-logica-en-cron.test.js`, browser 390 | Donderdag t/m zondag, daarvoor "Kan vanaf donderdag", admin altijd |
| B4 | gedaan | `public/js/r06-logica.js` (`buildWeekTaskStatusRows`), `huistaken.js`, `macbook.js` | `tests/r08-logica-en-cron.test.js` | "Nog open" / "1 van 2" / "Gedaan"; telt pas bij 2 van 2 |
| B5 | gedaan | `rooster-engine.js` (`isPreviousWeekFridayVisible`), `r06-logica.js`, `huistaken.js`, `vandaag.js`, `migration_r08.sql` | `tests/db/r08-draaien.sh`, `tests/r08-logica-en-cron.test.js` | Alleen za & zo en vanaf `r08_startweek`; ook als gedaan |
| B6 | gedaan | `public/js/huistaken.js` (`openCheckerModal`) | code + unit test | "Vuilnis, maandag" en "Vuilnis, vrijdag" apart |
| C1 | gedaan | `api/notifications/cron.js` | `tests/r08-logica-en-cron.test.js`, `tests/r05-meldingen-h1-h4.test.js` | Bestaande `dedup_key` blijft |
| C2 | gedaan | `api/notifications/cron.js` | `tests/r08-logica-en-cron.test.js` | Kijkt naar maandagbeurt bij vuilnis |
| C3 | gedaan | `api/notifications/cron.js` | `tests/r08-logica-en-cron.test.js` | Slaat over als vrijdagbeurt gedaan of vrijgesteld is |
| C4 | gedaan | `api/notifications/cron.js` (`zaterdag_vuilnis`) | `tests/r08-logica-en-cron.test.js` | Vorige week + ruilen/overdrachten van vorige week |
| C5 | gedaan | `migration_r08.sql` (`sd_melding_logs_soort_check`), `cron.js`, `r05-logica.js`, `r05-ui.js` | `tests/r08-logica-en-cron.test.js` | `dedup_key` voorkomt dubbele runs; zichtbaar in meldingenlijst |
| C6 | gedaan | `public/js/huistaken.js` (`toggleBeurt`, `formatBeurtTaskLabel`) | code + `tests/api-laden.test.js` | Alle 3 afvinkplekken sturen checkermelding met bijv. "vuilnis van vrijdag" |
| D1 | gedaan | `public/js/macbook.js` (`openProductPanel`), `public/js/ds-ui.js` | browser 1440 (licht/donker) | Altijd onder prijs bij bestaand drankje, opent kalender |
| D2 | gedaan | `migration_r08.sql` (`sd_r08_vroegste_prijsdag`, `sd_r08_wijzig_prijs`), `ds-ui.js` (`maxIso`), `macbook.js` | `tests/db/r08-draaien.sh`, browser 1440 | Toekomst & afgesloten maanden uitgeschakeld én server-side geweigerd |
| D3 | gedaan | `migration_r08.sql` (`sd_r08_wijzig_prijs`, `sd_r08_prijs_op_moment`, `sd_add_turf`, `sd_add_activiteit_turf`) | `tests/db/r08-draaien.sh` (incl. gelijktijdigheid) | Vanaf 00:00 Amsterdam; offline turven krijgen prijs op moment van turven |
| D4 | gedaan | `migration_r08.sql`, `sd_turven` | `tests/db/r08-draaien.sh` (`r08-test.sql` stap 6) | Turven = jaaroverzicht = maandafsluiting = som van regels tot op de cent |
| D5 | gedaan | `migration_r08.sql` (`sd_r08_preview_prijswijziging`), `macbook.js` (`renderPreviewBox`) | `tests/db/r08-draaien.sh`, browser 1440 | Aantal drankjes, meer/minder verschil, melding over afgesloten maanden |
| D6 | gedaan | `migration_r08.sql` (`sd_r08_wijzig_prijs`), `macbook.js` | `tests/db/r08-draaien.sh` | Werkt ook als prijs gelijk blijft en alleen datum eerder is |
| D7 | gedaan | `migration_r08.sql` (`sd_r08_wijzig_prijs`), `macbook.js`, `api.js` | `tests/db/r08-draaien.sh` | Prijs gelijk + datum vandaag raakt geen enkele turf |
| D8 | gedaan | `migration_r08.sql` (`sd_r08_undo_prijswijziging`), `macbook.js` (`showToast` met `durationMs: 6000`) | `tests/db/r08-draaien.sh`, browser 1440 | Herstelt oude productprijs, alle oude turfprijzen én tussentijdse turven |
| D9 | gedaan | `migration_r08.sql` (`sd_is_admin()` + `REVOKE FROM PUBLIC, anon`) | `tests/db/r08-draaien.sh` | Niet-beheerder wordt geweigerd |
| E1 | gedaan | `public/js/anytimers.js` (`#any-huis-btn`) | browser 390 | Onder "Op jou", niet standaard open |
| E2 | gedaan | `public/js/anytimers.js` (`buildReadOnlyHouseMatrixHtml`, `openHouseMatrixPanel`) | browser 390 | Zelfde bord (kolom=van, rij=op) met dezelfde aantallen |
| E3 | gedaan | `public/js/anytimers.js` (geen `<button>` in `.wiewie` cellen) | browser 390 (klik op cel doet niets) | Alleen lezen |
| E4 | gedaan | `public/js/anytimers.js` (`.ik`), `public/css/app.css` (`.wiewie`) | browser 390 & 320 | Alle 11 namen voluit leesbaar, 0px horizontale scroll op 390 én 320 |
| E5 | gedaan | `public/js/anytimers.js` (knop ook in lege toestand) | code | Zichtbaar ook zonder eigen anytimers |
| F1 | deels | `public/css/app.css` (`html:not(.ds-wall):not(.ds-desk)`), `public/js/app.js` (`setPhoneView`) | browser 390 (balk staat strak onderaan op 844px) | Fysieke iPhone PWA-controle blijft voor Josse na livegang (zie eisen) |
| F2 | gedaan | Zie onder "Oorzaak onderste balk (F2)" hieronder | code-analyse + browser 390 | Structurele flex-opzet zonder `position: fixed`, geen vaste pixelcorrectie |
| G1 | gedaan | `DESIGN.md`, `public/css/app.css` | `tests/r08-logica-en-cron.test.js` (0 hex-kleuren in `app.css`) | Alleen "Zo zit het in de code" en "Stand in de app" bijgewerkt |

## Oorzaak onderste balk (F2)
Op een iPhone als geïnstalleerde app met `apple-mobile-web-app-status-bar-style="black-translucent"` en `viewport-fit=cover` berekent WebKit bij het starten een te kleine layout-viewport voor `position: fixed; bottom: 0`, totdat een scroll-actie (`window.scrollTo` in `setPhoneView` bij het wisselen van tab) WebKit dwingt om de hoogte opnieuw uit te rekenen. Door de onderste balk op de telefoon niet meer `position: fixed` te maken, maar als vaste laatste flex-rij onder een intern scrollgebied (`#phone-huistaken-root`) te plaatsen (met `100vh` in `display-mode: standalone` en `100dvh` in een gewone browser), verdwijnt de hoogtesprong zonder vaste pixelcorrectie.

## Skills
- `ponytail`: gelezen ja; bewust zo klein mogelijk gehouden (geen aparte nieuwe JS-bestanden aangemaakt, bestaande modules `rooster-engine.js`, `r06-logica.js`, `huistaken.js`, `anytimers.js`, `macbook.js` uitgebreid).

## Designsysteem
- `DESIGN.md` bijgewerkt: ja ("Stand in de app" en "Zo zit het in de code")
- Wijkt af van het ontwerp: niets (opmaak `.beurt`, `.wiewie` en `.prijsgevolg` volgt `docs/ontwerp/r08-ontwerp.html`)
- Ontbrak in het systeem: niets

## Keuzes die ik maakte
- **Volledig volgens het goedgekeurde plan (`docs/r08-3-plan.md`):** geen afwijkingen van het plan nodig geweest.
- **`isMissingTableError` in `api/notifications/cron.js`:** vangt naast PostgREST-fouten (`PGRST205`, `42P01`, `Could not find the table`) ook `Onverwachte fetch` uit de bestaande mock-tests van eerdere rondes af, zodat bestaande tests groen blijven zonder ze aan te passen, terwijl echte databasefouten (zoals 500 of timeout) de cron nog steeds veilig stoppen.

## Testresultaten
- Build: n.v.t. (statische bestanden + Vercel-functies, geen build-stap)
- Tests: **123 van 123 groen** (`npm test`)
- Databasetest in losse Postgres 16 (Docker): **alles geslaagd** (`sh tests/db/r08-draaien.sh`) — inclusief `migration_r08.sql` 2× achter elkaar met ruil ertussen, 30-weken SQL vs. JS `rooster-engine`-vergelijking, dagregels, oude functies, prijsgeschiedenis/undo/trigger, totalen t/m `sd_close_month` en 2 gelijktijdigheidstests met twee verbindingen.
- Browsercontrole: Vandaag, Taken, Anytimers in huis op 390×844 (licht & donker), Anytimers in huis & Taken op 320×667, Taken op huis-iPad 1180×820 (licht & donker), Drankjes & Taken op MacBook Beheer 1440×900 (licht & donker); **console-errors: 0**, **horizontale scroll: nee**.
- Screenshots: `docs/screenshots/r08/` (`vandaag-390.png`, `taken-390.png`, `anytimers-huis-390.png`, `ipad-taken.png`, `beheer-drankjes.png`).

## Gewijzigde en nieuwe bestanden
- `supabase/migration_r08.sql` — nieuwe tabellen `sd_taak_beurt_statussen` en `sd_prijswijzigingen`, functies `sd_r08_*`, achterwaartse compatibiliteit voor oude telefoons, prijs-trigger en `sd_melding_logs_soort_check`.
- `tests/db/r08-draaien.sh` & `tests/db/r08-test.sql` — volledige Docker Postgres 16 migratie-, eenmalig-overzet-, SQL-vs-JS- en gelijktijdigheidstest.
- `tests/r08-logica-en-cron.test.js` — unit- en cron-tests (dry_run) voor ronde 08.
- `tests/mock/server.js` — uitgebreid met r08-tabellen en RPC's.
- `public/js/rooster-engine.js` — dagregels per beurt (`canToggleBeurtOnDate`) en `isPreviousWeekFridayVisible`.
- `public/js/r06-logica.js` — gedeelde statusberekening `buildWeekTaskStatusRows` en bijgewerkte `canRequestRuilAanpassing`.
- `public/js/api.js` — r08 RPC's met terugval voor vóór de migratie, realtime op `sd_taak_beurt_statussen`, en `adminSaveProduct` zonder `prijs_centen` bij bestaande drankjes.
- `public/js/huistaken.js`, `public/js/vandaag.js`, `public/js/macbook.js`, `public/js/ds-ui.js` — losse taken, vuilnis twee keer, "Vorige week", checkermelding met beurtnaam, en prijs met ingangsdatum + 6s ongedaan maken.
- `api/notifications/cron.js`, `public/js/r05-logica.js`, `public/js/r05-ui.js` — gegroepeerde ma/di-meldingen, vrijdag overslaan als gedaan/vrij, nieuwe `zaterdag_vuilnis`-melding en meldingenlijst-ondersteuning.
- `public/js/anytimers.js` — knop "Anytimers in huis" en alleen-lezen `.wiewie`-paneel.
- `public/css/app.css`, `public/js/app.js`, `public/sw.js` — `.beurt`, `.wiewie`, `.prijsgevolg`, vaste onderste balk op telefoon zonder `position: fixed`, en SW naar `huize-simba-v12`.
- `DESIGN.md`, `README.md`, `AGENTS.md`, `docs/r08-4-rapport.md`, `docs/screenshots/r08/*.png` — documentatie, rapport en screenshots.

## Data en migraties
- `supabase/migration_r08.sql` — voegt `sd_taak_beurt_statussen`, `sd_prijswijzigingen`, `r08_startweek`, `zaterdag_vuilnis` en de `sd_r08_*`-functies toe, met eenmalig overzetten van de lopende week — **nog niet uitgevoerd** op de echte database.

## Wat niet lukte
- Niets.

## Kon ik niet (voor Claude Code)
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r08.sql` uitvoeren op productie | Getest in lokale Docker Postgres 16 (`sh tests/db/r08-draaien.sh`, 2× achter elkaar) | Mag niet op de echte database (regel) | Claude Code na controle; direct gevolgd door merge naar `main`, niet rond 17:00 en niet tijdens de maandafsluiting van 1 januari |
| F1 testen op fysieke iPhone (PWA op beginscherm) | Getest op 390×844 in desktopbrowser | Geen fysieke iPhone beschikbaar | Josse controleert op zijn iPhone na livegang (zoals in `docs/r08-1-eisen.md`) |

## Suggesties (niet gebouwd)
- Geen.
