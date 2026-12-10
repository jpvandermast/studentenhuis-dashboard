# Review ronde 03: nieuwe navigatie en anytimer-fix (fase 1)

## Controle 1 — 10 december 2026
**Oordeel:** goedgekeurd na één kleine eigen fix
**Branch:** r03-navigatie-en-functies · gecontroleerd tot commit 0b64a7c

### In het kort (voor Josse)
Fase 1 is goed gebouwd: het anytimer-bord staat nu zoals het echte whiteboard (kolom = wie heeft, rij = op wie) met volledige namen, en de app heeft de nieuwe indeling met Vandaag, Turven, Taken, Agenda en Meer. Ik heb de omwisseling van de anytimers eerst op de echte gegevens getest in een proef die altijd wordt teruggedraaid: 25 anytimers en 21 correcties wisselen precies één keer, een tweede keer doet niets, en daarna heb jij er 8 op anderen en staat er 1 op jou. Ik vond één klein beveiligingspuntje (zie probleem 3) en heb dat zelf opgelost. De migratie is uitgevoerd en de ronde is gemerged. De rest (verjaardagen, samen eten, woonkamer, boodschappen) staat klaar als ronde 04.

### Eisen (fase 1)
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| A1 | ok | `anytimers-logica.js` `berekenHuisMatrix` (rijen = op, cellen per houder); `anytimers.js`, `admin.js` kop en uitleg | hoeklabel "Van → / Op ↓" |
| A2 | ok | `slice(0,3/4)` weg in `anytimers.js` en `admin.js`; screenshots 07–10 | iPad verticaal, MacBook horizontaal |
| A3 | ok (screenshot + CSS) | screenshot 07 (1024×768) en 08 (1194×834) | knoppen zelf niet met de hand getest |
| A4 | ok | proefmigratie in een teruggedraaide transactie op de echte data: elke cel na de wissel = gespiegelde cel ervóór, totaal 25 → 25 | alleen `bron = 'admin'` (alle 25 rijen) |
| A5 | ok | zelfde proef: tweede aanroep geeft `uitgevoerd: false`, stand ongewijzigd | beveiligd via `sd_instellingen` |
| A6 | ok | proef: Josse houder van 8, op Josse 1; screenshot 07 komt overeen (Annabel 1, Aimee 1, Lars 1, Jesse 4, Bastiaan 1) | |
| A7 | ok (code) | `admin.js`: `data-houder = c.houder_id`, `data-op = r.op.id`; log "X heeft nu N anytimers op Y" | zelfde API als r02 |
| A8 | ok | `tests/r02-anytimers.test.js`: alleen de richting-asserts aangepast, niets verwijderd | reden klopt met A1 |
| B1 | ok | `index.html` onderbalk, `nav-ui.js`, `aria-current="page"`, `body.phone-view-vandaag` | |
| B2 | ok voor fase 1 | `vandaag.js`, `vandaag-logica.js` + tests; screenshot 01 | Boodschappen-kaart en eetpolls → r04 |
| B3 | ok | `huistaken.js` `renderTakenPage` (Mijn taak / Rooster / Ruilen); oude namen worden in `app.js` omgezet | |
| B4 | ok | segmenten Turven / Bak-tijden / Anytimers ongewijzigd | |
| B6 | ok voor fase 1 | `settings.js` "Instellingen & meer", 4 groepen | Boodschappen en Mijn verjaardag → r04 |
| B8 | ok (code) | tabel "functie → nieuwe plek" in het rapport nagelopen tegen de code | niet alles klikkend getest (geen inlog) |
| B9 | ok | `style.css` min-height 44/52 px; geen geneste subtabs | |
| B10 | ok | `ipad-nav-btn` min-height 48 px, tandwiel met `aria-label="Instellingen"` | |
| B12 | ok | `macbook.js` 4 groepen; screenshot 09 | |
| Z1 | ok | `npm test` 57/57 | |
| Z2 | ok | `migration_r03.sql`: alleen `sd_`, `SECURITY DEFINER` + `search_path`, alleen `service_role` mag de functie draaien, policies gelijk aan wat er al stond | |
| Z3 | deels | 10 screenshots, maar niet elk scherm in elk formaat en thema | geen bezwaar voor fase 1 |
| Z4 | ok | geen cron of push aangeroepen | |
| Z5 | ok | `AGENTS.md`, `README.md` bijgewerkt | |
| B5, B7, B11, B13–B16, C, D, E, F, H5 | fase 2 | — | → ronde 04 |
| G1–G3, H1–H4 | fase 3 | — | → ronde 05 |

### Gevonden problemen
| # | Ernst | Wat | Waar | Afhandeling |
|---|---|---|---|---|
| 1 | laag | Screenshots niet volledig voor alle formaten en thema's (Z3) | `docs/screenshots/r03/` | geaccepteerd; in r04 volledig doen |
| 3 | laag | De omwisselfunctie was na het uitvoeren nog aan te roepen door `anon` en `authenticated` (Supabase geeft die standaard apart rechten; `REVOKE … FROM PUBLIC` is niet genoeg). Onschadelijk omdat hij daarna niets meer doet, maar onnodig open. | `supabase/migration_r03.sql` | zelf opgelost: rechten ingetrokken in de database en in het bestand |
| 2 | laag | De mock-server waarmee Antigravity testte staat niet in de repo, dus ingelogde schermen kon ik niet zelf naklikken | — | in r04 vragen om de mock mee te committen |

### Controles
- Build: geen build-stap · Syntax: `node --check` op alle `public/js/*.js` ok · Tests: 57/57
- Geheimen: niets gevonden in de diff · Supabase: alleen `sd_`, RLS aan, migratie getest (2×) in teruggedraaide transactie op de echte data
- App lokaal geladen op 390×844: inlogscherm met echte huisgenoten, geen horizontale scroll, geen 404's (alleen een service-worker-melding die door de testbrowser komt)
- Scope: geen ongevraagde functies; de 5-minuten-terugkeer naar Turven op de iPad hoort bij B10
- Aangepaste tests: alleen `r02-anytimers.test.js` (toegestaan via A8)
- Meldingenplanning (alvast voor H2): de laatste 3 runs van `huistaken-meldingen.yml` zijn geslaagd

### Klopte het rapport?
Ja, grotendeels. "Z3 gedaan" was iets te ruim (niet elk scherm in elk formaat en thema). Verder kwam alles wat ik naliep overeen met de code.

### Live zetten
Migratie uitgevoerd op 10 december 2026 (`sd_migration_r03` + `sd_migration_r03_rechten`): 25 anytimers en 21 correcties omgewisseld; Josse heeft er nu 8 (Aimee 1, Annabel 1, Bastiaan 1, Jesse 4, Lars 1) en er staat 1 op hem (Annabel). Supabase-advisors: geen meldingen over de nieuwe objecten. Daarna gemerged naar `main` (`Ronde 03: nieuwe navigatie en anytimer-fix`) en gepusht; Vercel bouwt productie vanaf `main`.
