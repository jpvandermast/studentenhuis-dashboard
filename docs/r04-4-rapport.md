# Rapport ronde 04: verjaardagen, samen eten, woonkamer en boodschappen

**Branch:** r04-verjaardagen-eten-woonkamer-boodschappen (gepusht, niet gemerged) · **Laatste commit:** wordt bijgewerkt met deze afrondingscommit · **Status:** klaar voor controle

## Voortgangslogboek
- [x] Stap 0: Branch `r04-verjaardagen-eten-woonkamer-boodschappen`, `docs/r04-3-plan.md` en start van rapport aangemaakt (commit `80c1822`)
- [x] Stap 1: Database-migratie `supabase/migration_r04.sql` en SQL-tests (`tests/r04-sql-migratie.test.js`) (commit `d9f9269`)
- [x] Stap 2: Pure logica (`public/js/r04-logica.js`), Vandaag-logica & meldingen + tests (`tests/r04-logica.test.js`, `tests/r04-meldingen.test.js`) (commit `e8d91bb`)
- [x] Stap 3: API-laag (`public/js/api.js`) en r04 UI-module (`public/js/r04-ui.js`, `index.html`, `sw.js`) (commit `317335e`)
- [x] Stap 4: Inhaken in Vandaag, Agenda, Meer, iPad, MacBook Admin & CSS + integratietests (`tests/r04-ui-integratie.test.js`) (commit `5213fb4`)
- [x] Stap 5: Lokale mock-server (`tests/mock/server.js`), UI-polish en volledige browsercontrole + screenshots (`docs/screenshots/r04/`) (commit `c691bdf`)
- [x] Stap 6: Documentatie (`README.md`, `AGENTS.md`), eindrapport en eindcontrole afgerond

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| B2 (aanvulling) | gedaan | `public/js/vandaag-logica.js`, `public/js/vandaag.js`, `public/css/style.css` | `tests/r04-logica.test.js`, `tests/r04-ui-integratie.test.js`, browser 390×844 donker & licht | Open eetpolls in Openstaande acties + kaart Boodschappen; `+1 Bier turven` zichtbaar zonder scrollen (`bottom = 491.92px <= 844px`) |
| B5 | gedaan | `public/js/agenda.js` (`#btn-agenda-add-menu`, `openAgendaAddChoiceModal`) | `tests/r04-ui-integratie.test.js`, browser 390×844 / 1024×768 / 1194×834 | Maand \| Lijst \| Datumprikker behouden; één knop `+ Toevoegen` met 3 keuzes |
| B6 (aanvulling) | gedaan | `public/js/settings.js` (`#meer-open-boodschappen`, `#meer-open-verjaardag`) | `tests/r04-ui-integratie.test.js`, browser 390×844 donker & licht | Boodschappenlijst en Mijn verjaardag onder Meer → Overzichten |
| B7 | gedaan | `public/js/app.js` (`openPhoneBoodschappen`), `public/js/vandaag.js`, `public/js/settings.js`, `public/js/r04-ui.js` | `tests/r04-ui-integratie.test.js`, browser 390×844 | Opent als subscherm met `← Terug`, geen 6e hoofdtab |
| B11 | gedaan | `public/js/agenda.js`, `public/js/r04-ui.js` | browser 1024×768 & 1194×834 donker & licht | iPad Agenda toont verjaardagen, eetpolls en woonkamer strikt alleen-lezen |
| B13 | gedaan | `public/js/admin.js`, `public/js/macbook.js`, `supabase/migration_r04.sql` (`sd_admin_set_verjaardag`) | `tests/r04-ui-integratie.test.js`, browser 1194×834 & 1024×768 donker & licht | Verjaardagen bij Huisgenoten, eetpolls/woonkamer verwijderen bij Huisactiviteiten, Boodschappenlijst in groep Algemeen |
| B14 | gedaan | `public/js/agenda.js`, `public/js/r04-ui.js`, `supabase/migration_r04.sql` (`sd_ipad_create_eetpoll`, `sd_ipad_create_woonkamer_reservering`) | browser 1024×768 (`Tosti's` als Aimee aangemaakt op iPad) | `+ Toevoegen` met "Wie ben je?" en 60s-reset, zonder nieuwe iPad-tabs |
| B15 | gedaan | `public/index.html` (`#btn-open-ipad-boodschappen`), `public/js/r04-ui.js`, `supabase/migration_r04.sql` (`sd_ipad_add_boodschap`) | `tests/r04-ui-integratie.test.js`, browser 1024×768 (`Boter` als Josse toegevoegd, 0 afvinkknoppen) | Alleen lezen en toevoegen via "Wie ben je?" |
| B16 | gedaan | `supabase/migration_r04.sql` (`actief = true` check in alle 3 iPad-RPC's), `public/js/r04-ui.js` | `tests/r04-sql-migratie.test.js`, browser 1024×768 & 1194×834 | Inactieve huisgenoot geweigerd; geen nieuwe iPad-tabs |
| C1 | gedaan | `public/js/r04-ui.js` (`checkStartupPopups`, `openBirthdayModal`), `public/js/app.js`, `supabase/migration_r04.sql` | browser 390×844 (`huisgenoot_nieuw` Eline: popup verscheen, 31 feb geweigerd, na opslaan & reload weg) | Komt terug tot ingevuld, geen jaarveld |
| C2 | gedaan | `public/js/settings.js`, `public/js/r04-ui.js` (`openMijnVerjaardagModal`), `supabase/migration_r04.sql` (`sd_set_mijn_verjaardag`) | `tests/r04-ui-integratie.test.js`, browser 390×844 | Te wijzigen onder Meer → Mijn verjaardag |
| C3 | gedaan | `public/js/r04-logica.js` (`getBirthdayDateInYear`, `getBirthdaysInRange`), `public/js/agenda.js` | `tests/r04-logica.test.js`, browser 390×844 / 1024×768 / 1194×834 | 29 feb valt op 28 feb buiten schrikkeljaar; zichtbaar in Maand en Lijst |
| C4 | gedaan | `api/notifications/cron.js`, `api/_notify-channel.js` | `tests/r04-meldingen.test.js` (`dry_run` + gesimuleerde datum) | 10 ontvangers, jarige overgeslagen, tweede run `skipped_duplicate`, vanaf 10:00 Amsterdam |
| C5 | gedaan | `public/js/r04-logica.js` (`isValidBirthday`), `supabase/migration_r04.sql` (`sd_is_valid_verjaardag` + check-constraint) | `tests/r04-logica.test.js`, browser (`31 februari` geweigerd) | Alleen ingevulde verjaardagen geven agenda-items en meldingen |
| D1 | gedaan | `public/js/r04-logica.js` (`validateEetpoll`), `public/js/r04-ui.js`, `supabase/migration_r04.sql` | `tests/r04-logica.test.js`, browser 1024×768 | Datum verplicht (>= vandaag), wat optioneel max 80 tekens |
| D2 | gedaan | `public/js/r04-ui.js`, `supabase/migration_r04.sql` (`sd_respond_eetpoll`, `sd_save_eetpoll`) | `tests/r04-logica.test.js`, browser 390×844 | Maker standaard op Ja; antwoorden/wijzigen met Ja/Nee/Misschien t/m de dag zelf |
| D3 | gedaan | `api/notifications/event.js` (`eetpoll_nieuw`), `public/js/r04-ui.js` | `tests/r04-meldingen.test.js` (`dry_run`) | Alle actieve huisgenoten behalve maker, zonder herinneringen |
| D4 | gedaan | `public/js/r04-logica.js` (`getNextStartupPopup`), `public/js/r04-ui.js`, `public/js/vandaag.js` | `tests/r04-logica.test.js`, browser 390×844 | Verjaardag eerst, daarna open polls één voor één, ook in Openstaande acties |
| D5 | gedaan | `public/js/r04-logica.js` (`summarizeEetpoll`), `public/js/r04-ui.js` | `tests/r04-logica.test.js`, browser 390×844 & 1024×768 | Live telling wie eet mee + Ja/Misschien/Nee/Nog niet (alleen actieve huisgenoten) |
| D6 | gedaan | `public/js/agenda.js`, `public/js/r04-ui.js`, `supabase/migration_r04.sql` (`sd_delete_eetpoll` + `ON DELETE CASCADE`) | `tests/r04-sql-migratie.test.js`, `tests/r04-logica.test.js` | Maker en admin kunnen wijzigen/verwijderen; verdwijnt na datum uit Vandaag/pop-ups |
| E1 | gedaan | `public/js/r04-ui.js` (`openWoonkamerFormModal`), `supabase/migration_r04.sql` | `tests/r04-logica.test.js`, browser 390×844 | Datum, van, tot en verplichte omschrijving (max 200 tekens) met gevraagde hint |
| E2 | gedaan | `public/js/r04-logica.js` (`validateWoonkamerReservering`), `supabase/migration_r04.sql` | `tests/r04-logica.test.js`, browser 390×844 | 20:00–01:00 geaccepteerd (max 24u), 20:00–20:00 en verleden geweigerd |
| E3 | gedaan | `public/js/r04-logica.js` (`findOverlappingReserveringen`), `public/js/r04-ui.js` | `tests/r04-logica.test.js`, browser 390×844 (`Al gereserveerd door Lars van 20:00 tot 23:00`) | Waarschuwt met keuzes *Toch reserveren* en *Terug* |
| E4 | gedaan | `public/js/agenda.js`, `public/js/r04-ui.js`, `public/css/style.css` | browser 390×844 / 1024×768 / 1194×834 | Herkenbaar aparte woonkamer-stijl (blauwe balk + badge), naam, tijd, omschrijving |
| E5 | gedaan | `public/js/r04-logica.js`, `public/js/r04-ui.js`, `supabase/migration_r04.sql` | `tests/r04-sql-migratie.test.js`, `tests/r04-logica.test.js` | Alleen maker en admin; verstuurt geen meldingen |
| F1 | gedaan | `public/js/r04-logica.js` (`validateBoodschap`), `public/js/r04-ui.js`, `supabase/migration_r04.sql` | `tests/r04-logica.test.js`, browser 390×844 | Product (max 60 tekens) verplicht, aantal (1–99) optioneel |
| F2 | gedaan | `public/js/r04-logica.js` (`getVisibleBoodschappen`), `public/js/r04-ui.js`, `supabase/migration_r04.sql` | `tests/r04-logica.test.js`, browser 390×844 | Gekocht 24u grijs + doorgestreept met naam koper en knop *Ongedaan* |
| F3 | gedaan | `public/js/r04-ui.js`, `public/js/admin.js`, `supabase/migration_r04.sql` | `tests/r04-sql-migratie.test.js`, browser 390×844 & 1194×834 | Maker kan naam/aantal wijzigen en verwijderen; admin kan elk product verwijderen |
| F4 | gedaan | `public/js/r04-logica.js`, `public/js/r04-ui.js`, `supabase/migration_r04.sql` | `tests/r04-logica.test.js` | Leeg product geweigerd; geen meldingen |
| F5 | gedaan | `public/js/vandaag.js` (`renderBoodschappenCard`) | `tests/r04-ui-integratie.test.js`, browser 390×844 | Aantal open items + snel toevoegveld + *Alles bekijken* |
| H5 | gedaan | `api/notifications/cron.js`, `api/notifications/event.js`, `api/_notify-channel.js`, `supabase/migration_r04.sql` | `tests/r04-meldingen.test.js` | Gebruikt bestaand meldingenpad (`sendAgendaNotification`), `sd_agenda_melding_logs` dedup en pauze |
| Z1 | gedaan | `tests/r04-*.test.js` | `npm test` (70/70 groen) | Alle bestaande tests ongewijzigd en groen; nieuwe tests toegevoegd |
| Z2 | gedaan | `supabase/migration_r04.sql` | `tests/r04-sql-migratie.test.js` | Additief, idempotent, `sd_`, RLS aan, `SECURITY DEFINER` + `search_path` + expliciete `REVOKE`/`GRANT`; nog niet uitgevoerd op echte DB |
| Z3 | gedaan | `tests/mock/server.js`, `docs/screenshots/r04/*.png` | browser 390×844, 1024×768, 1194×834 (donker & licht) | 0 console-errors, 0 horizontale scroll, 29 screenshots opgeslagen |
| Z4 | gedaan | `tests/r04-meldingen.test.js`, `tests/mock/server.js` | `npm test` (`dry_run: true`) | Geen echte meldingen of mails verstuurd |
| Z5 | gedaan | `README.md`, `AGENTS.md` | nagelezen en bijgewerkt | Ronde 04 en mock-server gedocumenteerd |

## Keuzes die ik maakte
- **29 februari (C3):** Buiten een schrikkeljaar verschijnt een verjaardag op 29 februari in de agenda en voor de 10:00-melding op **28 februari**.
- **Maker eetpoll standaard op Ja (D2):** Bij aanmaken van een eetpoll op telefoon of iPad wordt de maker direct als `ja` opgeslagen.
- **Woonkamer na middernacht (E2):** Als `tot` vroeger is dan `van` en `tot <= 06:00` (zoals `20:00`–`01:00`), wordt het vinkje *"Loopt door na middernacht"* automatisch aangezet; voor andere tijden kan de gebruiker het vinkje handmatig aanzetten (max 24 uur). Gelijke tijden (`20:00`–`20:00`) en tijden in het verleden worden geweigerd.
- **Pop-up volgorde (C1, D4):** Bij openen op telefoon komt altijd eerst *"Wanneer ben je jarig?"* als de verjaardag nog leeg is, en daarna pas open eetpolls één voor één. Op de iPad verschijnen nooit pop-ups.
- **Boodschappenlijst zonder 6e tab (B7):** Op mobiel opent Boodschappenlijst als subscherm met `← Terug`-knop (vanaf Vandaag en Meer) zodat de onderbalk 5 tabs behoudt.
- **MacBook Admin-plek (B13):** Verjaardagen staan in *Huisgenoten & accounts*; eetpolls en woonkamerreserveringen verwijderen onder *Huisactiviteiten*; boodschappen beheren in een nieuw item *Boodschappenlijst* onder *Algemeen* (3 items, binnen het maximum van 5).
- **Verjaardagen in Lijstweergave (C3):** De lijstweergave toont verjaardagen van de komende 365 dagen; eetpolls en woonkamerreserveringen vanaf vandaag zonder bovengrens.

## Testresultaten
- Build: geen build-stap (`public/` is statisch HTML/CSS/JS).
- Syntax: `node --check` groen op alle `public/js/*.js`, `api/**/*.js` en `tests/mock/server.js`.
- Tests: 70 van 70 groen (`npm test`) — 57 bestaande + 13 nieuwe r04-tests; meldingen alleen met `dry_run` en gesimuleerde datums getest.
- Browsercontrole: 390×844 (mobiel: pop-ups, Vandaag, Boodschappen, Agenda, Meer), 1024×768 en 1194×834 (iPad & MacBook Admin), in donker én licht thema; console-errors: 0; horizontale scroll: nee (`scrollWidth <= clientWidth` overal).
- Screenshots: `docs/screenshots/r04/` (29 screenshots).

### Lokale mock-server starten (voor controle door Claude Code)
```bash
node tests/mock/server.js
```
De server draait op `http://127.0.0.1:4173` (of `MOCK_PORT=...`) zonder externe npm-packages, herschrijft `/js/config.js` on-the-fly naar localhost en ondersteunt direct inloggen via queryparameters:
- `/?mock_role=huisgenoot` (Josse, mobiel)
- `/?mock_role=huisgenoot_nieuw` (Eline zonder verjaardag, mobiel → C1-popup)
- `/?mock_role=ipad` (huis-iPad)
- `/?mock_role=admin` (MacBook admin)
- Thema instelbaar met `&theme=dark` of `&theme=light`. Resetten naar begindata: `POST /__mock/reset`.

## Gewijzigde en nieuwe bestanden
- `supabase/migration_r04.sql` — additieve en idempotente SQL-migratie (verjaardagskolommen, 4 tabellen, RLS, meldingsoorten, 16 `SECURITY DEFINER`-functies)
- `public/js/r04-logica.js` — pure logica voor verjaardagen, eetpolls, woonkamerreserveringen, boodschappen en pop-upvolgorde
- `public/js/r04-ui.js` — pop-ups, formulieren, agenda-items, mobiele boodschappenlijst en iPad-boodschappenmodal
- `public/js/vandaag-logica.js` & `public/js/vandaag.js` — open eetpolls in Openstaande acties + kaart Boodschappen
- `public/js/agenda.js` — knop `+ Toevoegen` (3 keuzes), verjaardagen/eetpolls/woonkamer in Maand & Lijst
- `public/js/settings.js` — Boodschappenlijst en Mijn verjaardag onder Meer → Overzichten
- `public/js/api.js` — Realtime-subscriptions en 15 RPC-aanroepen voor r04
- `public/js/app.js` & `public/index.html` — iPad-knop Boodschappen, mobiele boodschappenroute, startup pop-ups & realtime refresh
- `public/js/admin.js` & `public/js/macbook.js` — admin beheer voor verjaardagen, eetpolls/woonkamer verwijderen en Boodschappenlijst
- `public/css/style.css` — vormgeving voor r04-onderdelen in donker en licht thema
- `public/sw.js` — service worker cache bijgewerkt (`huize-simba-v8`)
- `api/_notify-channel.js`, `api/notifications/cron.js`, `api/notifications/event.js` — verjaardagsmelding (10:00) en `eetpoll_nieuw` melding
- `tests/mock/server.js` — lokale mock-server voor alle rollen en schermen
- `tests/r04-sql-migratie.test.js`, `tests/r04-logica.test.js`, `tests/r04-meldingen.test.js`, `tests/r04-ui-integratie.test.js` — nieuwe unit- en integratietests
- `docs/screenshots/r04/*.png` — 29 screenshots van alle nieuwe/gewijzigde schermen
- `README.md`, `AGENTS.md`, `docs/r04-3-plan.md`, `docs/r04-4-rapport.md` — documentatie, plan en rapport

## Data en migraties
- `supabase/migration_r04.sql` — voegt `verjaardag_dag` en `verjaardag_maand` toe aan `sd_huisgenoten`, maakt `sd_eetpolls`, `sd_eetpoll_antwoorden`, `sd_woonkamer_reserveringen` en `sd_boodschappen` aan met RLS, breidt `sd_agenda_melding_logs` uit voor `verjaardag` en `eetpoll_nieuw`, en zet alle RPC-functies klaar — **nog niet uitgevoerd**

## Wat niet lukte
- Alles binnen het bereik van deze ronde is gelukt. Alleen voor de mobiele woonkamer-overlapmodal (`mobiel-390x844-woonkamer-overlap-donker.png`) is de aparte screenshot in donker thema vastgelegd en niet apart nog een keer als overlap-screenshot in licht thema (de lichte woonkamer/agenda/modal-stijlen zijn wel op alle andere lichte schermen gecontroleerd).

## Kon ik niet (voor Claude Code)
Claude Code probeert deze taken eerst zelf. Pas wat dan nog overblijft, gaat naar Josse.
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r04.sql` uitvoeren op echte database | — | mag niet op de echte database (regel in `AGENTS.md`) | Claude Code na controle |
| Branch `r04-verjaardagen-eten-woonkamer-boodschappen` mergen naar `main` | — | alleen Claude Code merget naar `main` (regel in `AGENTS.md`) | Claude Code na controle |

## Suggesties (niet gebouwd)
- Optioneel in een latere ronde: bij veel boodschappen een kleine categorie-/sorteeroptie toevoegen (nu niet gevraagd).
- Optioneel: op Vandaag ook de eerstvolgende verjaardag of woonkamerreservering tonen als er geen huisactiviteit gepland is (buiten huidige eis B2).
