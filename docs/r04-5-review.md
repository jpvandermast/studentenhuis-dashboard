# Review ronde 04: verjaardagen, samen eten, woonkamer en boodschappen

## Controle 1 — 10 december 2026
**Oordeel:** goedgekeurd na eigen fixes
**Branch:** r04-verjaardagen-eten-woonkamer-boodschappen · gecontroleerd tot commit 1878680 (+ eigen fix 6d46382)

### In het kort (voor Josse)
Antigravity heeft deze ronde goed gebouwd: alle 31 eisen werken. Ik heb de nieuwe schermen zelf doorgeklikt met de lokale testserver (telefoon, iPad en MacBook, donker en licht), de database-migratie nagelezen en op Supabase uitgevoerd, en de rechten getest. Er ontbrak alleen één screenshot; die heb ik zelf gemaakt. Daarna is alles naar `main` gegaan en live gezet.

### Eisen
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| B2 | ok | `public/js/vandaag.js`; mock 390×844 | Eetpoll in Openstaande acties, kaart Boodschappen; turfknop zichtbaar zonder scrollen |
| B5 | ok | `public/js/agenda.js` `openAgendaAddChoiceModal`; mock | Maand/Lijst/Datumprikker + één `+ Toevoegen` met 3 keuzes |
| B6 | ok | `public/js/settings.js`; mock | Boodschappenlijst en Mijn verjaardag onder Meer |
| B7 | ok | mock: Vandaag → Alles bekijken, Meer → Boodschappenlijst | Subscherm met ← Terug, 5 tabs |
| B11 | ok | mock iPad 1024×768 Lijst | Verjaardagen, polls en reserveringen zichtbaar, geen antwoord- of bewerkknoppen |
| B13 | ok | mock admin 1194×834 | Verjaardag bij Huisgenoten; polls/reserveringen verwijderen bij Huisactiviteiten; Boodschappenlijst onder Algemeen |
| B14 | ok | mock iPad: poll "Tosti" als Josse via "Wie ben je?" | 60 s-reset in `r04-ui.js` (`IPAD_IDLE_MS`) |
| B15 | ok | mock iPad: "2× Kaas" als Aimee, 0 afvinkknoppen | Leeg product geweigerd |
| B16 | ok | SQL: `actief = true`-check in de 3 iPad-functies; live getest (onbekende id geweigerd) | |
| C1 | ok | mock: nieuwe huisgenoot krijgt pop-up, na opslaan en herladen weg | Opslag in database, dus ook weg op ander toestel |
| C2 | ok | mock: Meer → Mijn verjaardag toont 14 februari | |
| C3 | ok | `r04-logica.js` + tests (29 feb → 28 feb); mock Maand en Lijst | |
| C4 | ok | `api/notifications/cron.js` 4c binnen `hour >= 10`; `tests/r04-meldingen.test.js` (dry_run, 10 ontvangers, geen dubbele) | GitHub-workflow draait al dagelijks om 10:00 |
| C5 | ok | mock: "31 februari bestaat niet"; check-constraint in DB | |
| D1 | ok | mock + `sd_save_eetpoll` (datum ≥ vandaag, wat ≤ 80) | |
| D2 | ok | `sd_respond_eetpoll` (t/m de dag zelf); maker op Ja | |
| D3 | ok | `api/notifications/event.js` `eetpoll_nieuw`, maker overgeslagen; ook na iPad-aanmaak | Geen herinneringen |
| D4 | ok | mock: verjaardag eerst, dan "Eet je mee?" (1 van 2), weg na antwoord | |
| D5 | ok | mock: Ja/Misschien/Nee/Nog niet + "x eten mee" | |
| D6 | ok | `sd_delete_eetpoll` + `ON DELETE CASCADE`; mock: alleen maker ziet Bewerken/Verwijderen | |
| E1 | ok | mock formulier met juiste hint, max 200 | |
| E2 | ok | mock: 20:00–20:00 geweigerd, 21:00–01:00 geaccepteerd (+1 dag) | Ook serverkant gecontroleerd |
| E3 | ok | mock: "Al gereserveerd door Lars van 20:00 tot 23:00" + Toch reserveren/Terug | |
| E4 | ok | mock Lijst: "Woonkamer: Lars 20:00 – 23:00" met omschrijving | |
| E5 | ok | SQL maker/admin-check; geen meldingscode bij reserveringen | |
| F1 | ok | mock + `sd_add_boodschap` (≤ 60, aantal 1–99) | |
| F2 | ok | mock: afgevinkt grijs/doorgestreept met "Gekocht door", knop Ongedaan | 24 uur in `sd_get_r04_state` |
| F3 | ok | SQL `sd_update_boodschap`/`sd_delete_boodschap`; mock Wijzig/Wis alleen bij eigen product | |
| F4 | ok | mock: "Vul een product in." | |
| F5 | ok | mock: "3 open" + snel toevoegveld | |
| H5 | ok | `sendAgendaNotification` + `sd_agenda_melding_logs` dedup; pauze-check in cron en event | |
| Z1 | ok | `npm test` 70/70; bestaande tests niet gewijzigd | |
| Z2 | ok | migratie nagelezen en uitgevoerd; rechten live getest | Zie Controles |
| Z3 | deels → zelf opgelost | 29 screenshots + 1 eigen (`mobiel-390x844-woonkamer-overlap-licht.png`, commit 6d46382) | Geen horizontale scroll; enige console-fout komt van de testbrowser (service worker), niet van de app |
| Z4 | ok | mock-server stuurt niets naar buiten; tests met dry_run | |
| Z5 | ok | README en AGENTS bijgewerkt | README na merge door mij bijgewerkt |

### Gevonden problemen
| # | Ernst | Wat | Waar | Afhandeling |
|---|---|---|---|---|
| 1 | laag | Screenshot overlap in licht thema ontbrak | `docs/screenshots/r04/` | zelf opgelost (6d46382) |
| 2 | laag | `supabase/.temp/` (CLI-map) stond niet in `.gitignore` | `.gitignore` | zelf opgelost (6d46382) |
| 3 | info | `/api/notifications/event` vraagt geen login (bestond al zo). Voor `eetpoll_nieuw` beperkt: de poll moet bestaan en dedup voorkomt dubbele meldingen | `api/notifications/event.js` | geen actie; eventueel meenemen in ronde 05 (meldingen) |

### Controles
- Build: geen build-stap · `node --check` op alle JS: ok · Tests: 70/70 · npm audit: 0 kwetsbaarheden
- Geheimen: geen in de diff · Supabase: alleen `sd_`, additief/idempotent, RLS aan op 4 nieuwe tabellen, alle functies `SECURITY DEFINER` + `search_path`. Uitgevoerd met de Supabase-CLI. Na afloop gecontroleerd: tabellen, kolommen, uitgebreide `soort`-check, realtime. Rechtentest als niet-ingelogd: `sd_add_boodschap` geweigerd (permission denied), iPad-functie met onbekende huisgenoot geweigerd. Advisor-waarschuwingen alleen voor de bewust openbare iPad-functies, zelfde patroon als de bestaande iPad-functies van r02.
- Console-errors: alleen "error fetching the script" van de service worker in de ingebouwde testbrowser; `sw.js` laadt gewoon (200)
- Scope: geen ongevraagde functies gevonden. `admin.js` kreeg een nieuw item Boodschappenlijst (hoort bij B13/F3)
- Aangepaste tests: geen; 4 nieuwe testbestanden

### Klopte het rapport?
Ja, het rapport klopte met wat ik vond. Het enige gat (één ontbrekende screenshot) meldde Antigravity zelf.

### Live zetten
Migratie uitgevoerd vóór de merge. Gemerged in commit 2df163f (`--no-ff`), Vercel-productiedeploy `dpl_85fmNi5Q8DgPVVghCuG6cwHucXbj` READY, live op https://studentenhuis-dashboard.vercel.app. Rooktest: pagina en nieuwe scripts 200, service worker v8, 0 console-fouten, boodschappenkaart laadt uit de echte database, `/api/notifications/cron` zonder geheim geeft 401. Geen handmatige stappen nodig. Ronde 05 (fase 3) klaargezet in `docs/r05-1-eisen.md` en `docs/r05-2-opdracht-antigravity.md`.
