# Plan ronde 08: vuilnis twee keer, prijs met ingangsdatum en anytimers in huis

*Branch: r08-vuilnis-prijs-anytimers · Uitvoering: in één keer*

## Wat ik heb gelezen
- `AGENTS.md`: vaste afspraken (prefix `sd_`, RLS aan, additieve/idempotente migraties, nooit live `sd_close_month` of echte meldingen draaien, CommonJS in `api/`).
- `docs/r08-1-eisen.md` (maatstaf) en `docs/r08-2-opdracht-antigravity.md`: eisen A1–G1, valkuilen en testscenario's.
- `DESIGN.md`, `../../Designsysteem/01-regels.md` en `docs/ontwerp/r08-ontwerp.html`: goedgekeurde opmaak voor `.beurt`, `.wiewie` en `.prijsgevolg`, zonder losse kleurcodes.
- `docs/r07-5-review.md`: let op gelijktijdige database-acties (`FOR UPDATE` / lockvolgorde) en achterwaartse compatibiliteit.
- Bestaande code: `supabase/` (`migration_huistaken.sql`, `migration_ronde_2.sql`, `migration_r02.sql`, `migration_r05.sql`, `migration_r06.sql`, `migration_r07.sql`, `schema.sql`), `api/notifications/cron.js` & `event.js`, `api/_push-helper.js`, `public/js/rooster-engine.js`, `huistaken.js`, `vandaag.js`, `anytimers.js`, `macbook.js`, `r05-logica.js`, `r06-logica.js`, `api.js`, `app.js`, `nav-ui.js`, `public/css/app.css`, `public/index.html`, `public/sw.js`.

## Designsysteem
- `DESIGN.md` gelezen: ja · algemene regels gelezen: ja, versie 1.0 · ontwerp (`docs/ontwerp/r08-ontwerp.html`) helemaal gelezen: ja (browsercontrole volgt tijdens het bouwen).
- Waar de kleuren en maten in de code komen: alleen `public/css/thema.css`, `public/css/basis.css` en `public/css/app.css` (geen losse kleurcodes in JS/HTML).

## Techniek (mijn keuzes)
- **Stack:** blijft ongewijzigd (statische HTML/CSS/JS in `public/`, CommonJS-functies in `api/`, Supabase met prefix `sd_`, tests via `node --test`).
- **Taken & vuilnis (A, B):** nieuwe tabel `sd_taak_beurt_statussen` met unieke sleutel `(week_maandag, taak_id, beurt)` (`beurt` ∈ `'enkel' | 'maandag' | 'vrijdag'`). De status hangt dus aan de taak+beurt, niet aan de persoon. Eigenaar wordt altijd berekend via `rooster-engine.js`. De oude tabel `sd_taak_statussen` blijft bestaan voor compatibiliteit.
- **Meldingen (A5, C):** `api/notifications/cron.js` groepeert taken per persoon (maandag/dinsdag 1 melding), leest `sd_taak_beurt_statussen` voor dinsdag (maandagbeurt), vrijdag (vrijdagbeurt) en zaterdag (`prevWeekMonday`, nieuwe soort `'zaterdag_vuilnis'`).
- **Prijs met ingangsdatum (D):** nieuwe tabel `sd_prijswijzigingen` (bewaart oude prijs, ingangsdatum en per gewijzigde turf de oude `prijs_centen` voor exacte 6s-undo én voor offline turven van vóór de ingangsdatum). Drie RPC's (`sd_r08_preview_prijswijziging`, `sd_r08_wijzig_prijs`, `sd_r08_undo_prijswijziging`) + hulpfunctie `sd_r08_prijs_op_moment` aangeroepen vanuit `sd_add_turf` en `sd_add_activiteit_turf`.
- **Anytimers in huis (E):** alleen-lezen tabel `.wiewie` in een bestaand `SD.dsUi.openPanel` achter de knop "Anytimers in huis" op de telefoon (ook als je zelf geen anytimers hebt).
- **Onderste balk iPhone (F):** op telefoon wordt `.phone-shell` een `position: fixed; inset: 0; display: flex; flex-direction: column`-container; `#phone-huistaken-root.app-scroll` scrolt intern (`flex: 1; overflow-y: auto`) en `.ds-tabs.phone-nav` wordt een gewone flex-voet (`flex: none`) in plaats van `position: fixed; bottom: 0`. `interactive-widget=resizes-content` gaat uit `index.html`. Geen vaste pixelcorrectie.

## Fases
- Fase 1 (deze ronde, alles in één keer): A1–A5, B1–B6, C1–C6, D1–D9, E1–E5, F1–F2, G1.

## Aanpak in gewone taal
Ik bouw de ronde in vijf kleine stappen die steeds direct getest en gecommit worden. Eerst leg ik de database-uitbreiding (`migration_r08.sql`) en de gedeelde rekenregels vast, inclusief terugval voor telefoons met de oude app en een migratietest. Daarna pas ik de schermen voor losse taken en de twee vuilnisbeurten aan (telefoon, huis-iPad en Beheer) plus de meldingen op ma/di/vr/za. Vervolgens bouw ik de prijs met ingangsdatum en 6 seconden ongedaan maken in Beheer, en tot slot het alleen-lezen anytimer-overzicht en de vaste onderste balk op de telefoon. Elke stap werkt de mock-server en tests mee bij.

## Stappen
| # | Stap | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 1 | SQL-migratie `migration_r08.sql` + mock-server | A1–A3, B2–B5, C5, D2–D9 | `supabase/migration_r08.sql`, `tests/mock/server.js`, `tests/db/r08-*` | `npm test` + dubbele migratie in lokale Postgres (indien beschikbaar) |
| 2 | Taken los & vuilnis twee keer (logica + UI) | A1–A4, B1–B6, C6 | `public/js/rooster-engine.js`, `r06-logica.js`, `api.js`, `huistaken.js`, `vandaag.js`, `macbook.js`, `public/css/app.css` | `npm test` (nieuwe unit-tests) + browser 390/iPad/1440 |
| 3 | Meldingen ma/di/vr/za + meldingenlijst | A5, C1–C5 | `api/notifications/cron.js`, `public/js/r05-logica.js` | `npm test` (dry_run & gesimuleerde datums) |
| 4 | Prijs met ingangsdatum in Beheer | D1–D9 | `public/js/api.js`, `public/js/macbook.js`, `public/css/app.css` | `npm test` + browser 1440 licht/donker |
| 5 | Anytimers in huis + onderste balk + afronden | E1–E5, F1–F2, G1 | `public/js/anytimers.js`, `public/js/app.js`, `public/css/app.css`, `public/index.html`, `public/sw.js`, `DESIGN.md`, `README.md` | `npm test` + browser 390 & 320 licht/donker + screenshots |

## Data (Supabase)
- **Nieuwe tabellen (prefix `sd_`, RLS aan):**
  - `sd_taak_beurt_statussen` (`week_maandag, taak_id, beurt, status, gedaan_door_huisgenoot_id, bron, notitie, afgevinkt_op, updated_at`, uniek op `(week_maandag, taak_id, beurt)`). RLS: iedereen leest, direct schrijven alleen admin (huisgenoten/checker via `SECURITY DEFINER`-RPC).
  - `sd_prijswijzigingen` (`id, product_id, oude_prijs_centen, nieuwe_prijs_centen, geldt_vanaf, oude_turf_prijzen, aangemaakt_op, ongedaan_op`). RLS: alleen admin.
- **Nieuwe/aangepaste functies (prefix `sd_`):**
  - `sd_r08_toggle_taak_beurt(p_week_maandag, p_taak_id, p_beurt, p_gedaan, p_bron)` (handhaaft zondag–vrijdag voor ma/enkel en donderdag–zondag voor vr, behalve admin).
  - `sd_r08_checker_update_beurt(p_week_maandag, p_taak_id, p_beurt, p_status, p_gedaan_door_id, p_notitie, p_bron)`.
  - `sd_toggle_taak_status` (oude RPC): blijft werken voor 1 taak (vuilnis → alleen `maandag`), weigert met nette foutmelding als de persoon 2+ taken heeft (oude app vinkt nooit een tweede taak mee).
  - `sd_get_huistaken_state`: voegt `beurt_statussen`, `vorige_week_maandag` en (op za/zo) `vorige_week_beurt_statussen` + ruilen/overdrachten van vorige week toe; laat bestaande velden intact.
  - `sd_r06_ruil_aanpassing_*` / `sd_r06_admin_undo_ruil`: controleren `sd_taak_beurt_statussen` op `(week_maandag, taak_id)`.
  - `sd_r08_preview_prijswijziging`, `sd_r08_wijzig_prijs`, `sd_r08_undo_prijswijziging` (alleen admin; `FOR UPDATE` op `sd_producten`; controleert `sd_maandoverzichten`), en `sd_r08_prijs_op_moment` (aangeroepen in `sd_add_turf` en `sd_add_activiteit_turf`).
  - `sd_melding_logs_soort_check`: uitgebreid met `'zaterdag_vuilnis'`.
- **Migratiebestand:** `supabase/migration_r08.sql` (additief, idempotent, inclusief eenmalige backfill van bestaande `sd_taak_statussen` naar `sd_taak_beurt_statussen` met vuilnis → `maandag`; niet uitgevoerd op de echte database).

## Lastige regels uitgewerkt
| Eis | Situatie halverwege | Wat verandert er | Uitkomst ervoor → erna | Vastgelegd of steeds berekend | Test |
|---|---|---|---|---|---|
| A1, A3 | Week ma 28 dec: Josse heeft Badkamer én Woonkamer, beide `open`. | Josse vinkt Badkamer af. | Badkamer `open`, Woonkamer `open` → Badkamer `gedaan`, Woonkamer blijft `open` (ook na herladen en bij Checken/Beheer). | Status vastgelegd per `(week_maandag, taak_id, beurt)`; taakeigenaar steeds berekend via `rooster-engine`. | Unit- + DB-test: 2 taken, 1 afvinken, herladen. |
| B2, B3, B5 | Week ma 28 dec: Josse heeft Vuilnis; `maandag` is `gedaan` op zo 27 dec, `vrijdag` is nog `open`. | Klok gaat naar za 2 jan (`getTaskWeekMonday` = ma 4 jan, nieuwe week met Annabel op Vuilnis). | Vr 1 jan: Vuilnis staat op "1 van 2" (telt niet mee in "x van 7 klaar"). Za 2 jan: Josse ziet "Vorige week: Vuilnis (vrijdag)" en kan t/m zo 3 jan 23:59 afvinken én terugdraaien. Ma 4 jan: regel weg, blijft `open`. Annabel kan haar eigen vrijdag pas vanaf do 7 jan. | Beurtstatus vastgelegd op `week_maandag = 2026-12-28`, `beurt = 'vrijdag'`; venster en zichtbaarheid berekend op Amsterdam-datum. | Unit- + DB-test: za 2 jan, zo 3 jan (ook "Toch niet"), ma 4 jan (server weigert). |
| B + Ruil | Week ma 28 dec: Josse heeft Vuilnis en vinkt `maandag` af op ma 28 dec. | Op wo 30 dec ruilt Josse Vuilnis (hele taak) met Lars. | Ervoor: Josse heeft Vuilnis (`maandag=gedaan, vrijdag=open`). Erna: Lars heeft Vuilnis; `maandag` blijft `gedaan`, `vrijdag` is `open` voor Lars en vr/za-meldingen gaan naar Lars. | Status blijft op `(2026-12-28, vuilnis, maandag)`; eigenaar berekend uit rooster + ruil. | Unit- + cron-test: maandag gedaan, daarna ruil naar Lars. |
| A5, C1–C5 | Week ma 28 dec: Josse heeft Badkamer (`gedaan`) en Vuilnis (`maandag=open, vrijdag=open`). | Di 29 dec 17:00 cron draait 2×; daarna za 2 jan 17:00 cron draait 2× met `vrijdag=open`. | Di: 1 melding aan Josse met alléén Vuilnis (niet Badkamer), 2e run overgeslagen (`dedup_key`). Za: 1 melding `'zaterdag_vuilnis'` aan Josse (eigenaar van 28 dec, niet Annabel), ook zichtbaar in meldingenlijst; 2e run overgeslagen. | Verzonden meldingen vastgelegd in `sd_melding_logs` (`dedup_key`); open beurten steeds berekend uit `sd_taak_beurt_statussen`. | Cron-tests (dry_run) op ma, di, vr, za + dubbele run. |
| D2–D6, D8 | Bier staat op € 0,40; in dec zijn 10 turven op 10–19 dec (€ 0,52), 5 op 23–25 dec (€ 0,40), 2 op huisactiviteit 24 dec (€ 0,40), 1 ongedaan gemaakte turf (€ 0,52). Nov is afgesloten. | Op 29 dec zet admin Bier op € 0,45 vanaf 15 dec; tikt binnen 6s "Ongedaan maken". | Preview toont alleen actieve turven ≥ 15 dec met andere prijs (niet de ongedane). Na opslaan: 10–14 dec blijft € 0,52; ≥ 15 dec (incl. activiteit en € 0,40-turven) wordt € 0,45. Na "Ongedaan maken": elke turf exact terug naar eigen oude prijs (€ 0,52 resp. € 0,40) en product terug naar € 0,40. Datum in nov wordt geweigerd. | Turfprijzen vastgelegd in `sd_turven.prijs_centen`; snapshot in `sd_prijswijzigingen.oude_turf_prijzen`; totalen/maandafsluiting steeds berekend uit `sd_turven`. | DB- + unit-test: 3 prijzen, activiteit, ongedane turf, undo, afgesloten maand, niet-admin. |
| D + Offline | Bier was € 0,52, op 29 dec gewijzigd naar € 0,45 vanaf 20 dec. | Op 30 dec komt offline turf binnen met `client_created_at` = 18 dec 21:00; tegelijk turft iemand live op 29 dec tijdens opslaan. | Offline turf van 18 dec krijgt € 0,52 (vóór ingangsdatum 20 dec); live turf tijdens opslaan wacht op `FOR UPDATE`-lock en krijgt € 0,45. | Prijsgeschiedenis vastgelegd in `sd_prijswijzigingen`; geldende prijs op `created_at` berekend door `sd_r08_prijs_op_moment`. | DB-test: offline turf vóór en na ingangsdatum. |

## Keuzes en aannames
- **Nieuwe tabel in plaats van `sd_taak_statussen` ombouwen:** voorkomt brekende constraint-wijzigingen op een live database terwijl oude telefoons nog actief zijn. Bestaande rijen van de live-week worden idempotent overgezet (`vuilnis` → `maandag`).
- **Oude app met 2 taken:** `sd_toggle_taak_status` weigert met een duidelijke melding als iemand 2+ taken heeft, zodat een oude telefoon nooit per ongeluk een tweede taak meevinkt en ook niet vastloopt.
- **Zaterdagmelding tijdstip (C4):** gebruikt 17:00 Amsterdam (gelijk aan de bestaande Vercel Cron `0 16 * * *` die al dagelijks draait). Geen wijziging aan `vercel.json` nodig.
- **D7 zonder prijswijziging:** als alleen naam/verpakking/drempel/volgorde wijzigt en "Geldt vanaf" op vandaag staat met ongewijzigde prijs, gebruikt Beheer de bestaande `adminSaveProduct`-update en raakt `sd_turven` niet aan.
- **F1/F2 onderste balk:** interne scroll in `#phone-huistaken-root` binnen `position: fixed; inset: 0` op telefoon is de meest betrouwbare iOS-PWA-oplossing zonder apparaatspecifieke pixelcorrecties. Echte iPhone-controle blijft voor Josse na livegang (zoals in de eisen).

## Wat ik niet kan doen
- Migratie `supabase/migration_r08.sql` uitvoeren op de echte Supabase-database (doet Claude Code na controle).
- F1 op een fysieke iPhone als PWA op het beginscherm controleren (doet Josse na livegang).
- Lokale Postgres-test voor `tests/db/r08-draaien.sh`: ik controleer tijdens het bouwen of Docker of lokale `psql` beschikbaar is; zo niet, meld ik dat onder "Kon ik niet".

## Plancontrole
*(Wordt ingevuld door Claude Code.)*
