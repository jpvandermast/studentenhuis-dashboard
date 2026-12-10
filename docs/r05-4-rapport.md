# Rapport ronde 05: meldingenlijst, agenda-koppeling en meldingen testen

**Branch:** r05-meldingenlijst-agenda-koppeling (gepusht, niet gemerged) · **Laatste commit:** wordt bijgewerkt met deze afrondingscommit · **Status:** klaar voor controle

## Voortgangslogboek
- [x] Stap 0: Branch `r05-meldingenlijst-agenda-koppeling`, `docs/r05-3-plan.md` en start van rapport aangemaakt (`ad6b66c`)
- [x] Stap 1: Database-migratie (`supabase/migration_r05.sql`) en SQL-tests (`tests/r05-sql-migratie.test.js`) — 73/73 tests groen (`89fef76`)
- [x] Stap 2: Pure logica (`public/js/r05-logica.js`), ICS-filter, Push-TTL, H1/H4-tests — 81/81 tests groen (`d053eea`)
- [x] Stap 3: Frontend UI (`public/js/r05-ui.js`, `settings.js`, `app.js`, `api.js`, `index.html`, `sw.js`, `style.css`) & integratietests — 85/85 tests groen (`e942796`)
- [x] Stap 4: Mock-server uitgebreid (`tests/mock/server.js`) & browsercontrole op 390×844, 1024×768 en 1194×834 (donker & licht) + 14 screenshots (`58a558c`)
- [x] Stap 5: Documentatie (`README.md`, `AGENTS.md`), H1/H4-uitleg, eindrapport & eindcontrole afgerond

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| G1 | gedaan | `public/index.html` (`#phone-bell-btn`), `public/js/r05-ui.js`, `public/js/r05-logica.js`, `public/js/app.js`, `supabase/migration_r05.sql` (`sd_get_mijn_meldingen`, `sd_mark_melding_gelezen`, `sd_mark_alle_meldingen_gelezen`) | `tests/r05-logica.test.js`, `tests/r05-ui-integratie.test.js`, `tests/r05-sql-migratie.test.js`, browser 390×844 donker & licht + inactieve huisgenoot | Laatste 30 eigen meldingen uit `sd_melding_logs` + `sd_agenda_melding_logs` (ook zonder push/internet gelogde meldingen). Tik op item markeert gelezen en opent bijbehorend onderdeel. Op iPad/MacBook/inactief account verborgen. |
| G2 | gedaan | `public/js/settings.js` (`buildAgendaSyncHtml`), `public/css/style.css`, `supabase/migration_r05.sql` (`sd_agenda_tokens` kolommen + `sd_set_agenda_voorkeuren`) | `tests/r05-ui-integratie.test.js`, `tests/r05-logica.test.js`, browser 390×844 donker & licht | Groepen **Huis** (*Huisactiviteiten*, *Samen eten en woonkamer*, *Verjaardagen*) en **Persoonlijk** (*Mijn huistaak*) met aan/uit-schakelaars onder *Meer → Agenda op je telefoon*. |
| G3 | gedaan | `api/agenda/[token].js` (`buildIcsCalendar`, `normalizeAgendaPrefs`), `public/js/settings.js` | `tests/r05-agenda-ics.test.js`, browser + `.ics`-download op `http://127.0.0.1:4173` | Standaard: Huisactiviteiten + Mijn huistaak AAN, Samen eten/woonkamer + Verjaardagen UIT. Uitleg over verversvertraging staat direct onder de schakelaars. Bestaande link past zich live aan. |
| H1 | gedaan | `api/notifications/cron.js`, `api/_push-helper.js`, `tests/r05-meldingen-h1-h4.test.js` | `tests/r05-meldingen-h1-h4.test.js` (`dry_run: true` + gesimuleerde datums + gemockte log-tabel) | Alle scenario's groen. Dinsdagtijd (`12:00`) bewust niet aangepast; zie *H1-uitkomst* hieronder. |
| H2 | niet | — | — | Expliciete taak voor Claude Code bij de controle (GitHub Actions + `CRON_SECRET`). |
| H3 | niet | — | — | Expliciete taak voor Claude Code bij de controle (1 echte testmelding alleen naar Josse). |
| H4 | gedaan | `public/js/r05-logica.js` (`PUSH_TTL_BY_SOORT`, `getPushOptionsForSoort`), `api/_push-helper.js`, `api/_notify-channel.js` | `tests/r05-logica.test.js`, `tests/r05-meldingen-h1-h4.test.js` (incl. `web-push` headercontrole) | Per-soort `TTL` en `urgency` meegegeven aan `webpush.sendNotification`; zie *H4-uitleg* hieronder. |
| Z1 | gedaan | `tests/r05-*.test.js` | `npm test` (85/85 groen) | Alle 70 bestaande tests ongewijzigd en groen; 15 nieuwe ronde-05-tests toegevoegd. |
| Z2 | gedaan | `supabase/migration_r05.sql` | `tests/r05-sql-migratie.test.js` | Strikt additief, idempotent, alleen `sd_`, RLS aan, alle 5 functies `SECURITY DEFINER` + `SET search_path = public` + `REVOKE` voor `PUBLIC` en `anon`. **Nog niet uitgevoerd op de echte database.** |
| Z3 | gedaan | `tests/mock/server.js`, `docs/screenshots/r05/*.png` | browser 390×844, 1024×768 en 1194×834 (donker & licht) | 0 console-errors, 0 horizontale scroll, 14 screenshots opgeslagen. |
| Z4 | gedaan | `tests/r05-meldingen-h1-h4.test.js`, `tests/mock/server.js` | `npm test` (`dry_run: true`, gemockte `fetch`) | Geen echte meldingen of e-mails verstuurd. |
| Z5 | gedaan | `README.md`, `AGENTS.md` | nagelezen | Ronde 05 en mock-server gedocumenteerd. |

---

## H1-uitkomst (huistaakmeldingen)
Getest via `api/notifications/cron.js` met `dry_run: true` en gesimuleerde Amsterdam-datums (en met een gemockte logtabel zonder push-abonnementen voor de dubbele-run-check):

1. **Maandag 09:00 (`2026-12-14T08:55+01:00` en `09:05+01:00`):**
   - Vóór `09:00`: `0` maandagmeldingen.
   - Vanaf `09:00`: exact `8` meldingen (`"Huistaak vandaag: <taaknaam>"`) voor alle actieve huisgenoten met een echte taak; de `3` huisgenoten met `VRIJ` en inactieve huisgenoten krijgen geen melding.
2. **Dinsdag 12:00 (`2026-12-15T11:55+01:00` en `12:05+01:00`):**
   - Vóór `12:00`: `0` herinneringen.
   - Vanaf `12:00`: alleen wie nog op `open` staat (of nog geen statusrij heeft) krijgt `"Herinnering: <taaknaam>"`. Huisgenoten met status `gedaan`, `vrijgesteld` of `gedaan_door_ander` (en `VRIJ`) worden overgeslagen.
   - **Let op voor Josse (tijd van de herinnering):** De code staat nu op **dinsdag 12:00** (en de GitHub-workflow draait op dinsdag om 12:00 Nederlandse tijd). Omdat je aangaf mogelijk op maandagavond een herinnering te verwachten, heb ik dit **niet** aangepast. Wil je die herinnering liever op maandagavond, laat dat dan weten aan Claude Code/chat voordat de tijd wordt gewijzigd.
3. **Vrijdag 09:00 (`2026-12-18T09:05+01:00`):**
   - Alleen de huisgenoot met de vuilnistaak krijgt `"Vuilnis op vrijdag"` (`1` melding), behalve als die persoon is `vrijgesteld` (`0` meldingen).
4. **Geen dubbele meldingen & pauzefunctie:**
   - Een tweede run voor dezelfde maandag geeft voor alle 8 huisgenoten `skipped_duplicate` (dankzij unieke `dedup_key` in `sd_melding_logs`).
   - Als `meldingen_gepauzeerd = true` is, stopt `cron.js` direct met `{ ok: true, paused: true }` zonder meldingen te versturen of te loggen.

---

## H4-uitleg (offline pushlevering & bewaartijd / TTL)
Voorheen gaf onze server geen bewaartijd (`TTL`) mee aan `webpush.sendNotification(...)`, waardoor `web-push` stilzwijgend de standaardwaarde van 4 weken gebruikte. Nu geeft `getPushOptionsForSoort(soort)` in `public/js/r05-logica.js` per meldingssoort een gerichte bewaartijd en urgentie mee (getest op de gegenereerde HTTP-headers van `web-push`):

| Meldingssoort | Bewaartijd (TTL) | Urgentie | Reden |
|---|---|---|---|
| `eetpoll_nieuw`, `verjaardag`, `vrijdag_vuilnis` | **12 uur** (`43200 s`) | `normal` | Alleen relevant op de dag/avond zelf; daarna verouderd. |
| `maandag`, `prikker_herinnering_deadline` | **24 uur** (`86400 s`) | `normal` / `high` (deadline) | Geldt voor die dag; de dag erna volgt eventueel de nieuwe herinnering. |
| `dinsdag_herinnering`, `afgevinkt_checker` | **48 uur** (`172800 s`) | `high` (dinsdag) / `normal` | Mag tot twee dagen later nog binnenkomen als iemand even zonder bereik zat. |
| `ruilverzoek`, alle ruilmeldingen, huisactiviteiten, nieuwe/gekozen datumprikker | **72 uur** (`259200 s`) | `high` (`ruilverzoek`) / `normal` | Blijft meerdere dagen relevant. |
| `test` | **5 minuten** (`300 s`) | `high` | Directe testmelding hoeft later niet meer na te komen. |

**Wat gebeurt er echt als een toestel geen internet heeft (eerlijk en zonder loze beloftes):**
- **Android (Chrome / FCM):** Google's pushdienst (FCM) bewaart een onbezorgde pushmelding maximaal tot de opgegeven `TTL` (bij ons 12–72 uur). Zodra de telefoon weer internet heeft binnen die tijd, probeert FCM de melding alsnog af te leveren. In extreme spaarstand (*Doze* / batterijbesparing van sommige telefoonmerken) kan levering soms vertraagd zijn, maar de `TTL` voorkomt in elk geval dat een oude eetpoll van dagen terug nog binnenkomt.
- **iPhone (Safari PWA / APNs):** Webpush op iPhone werkt alleen als de app via **Zet op beginscherm** is toegevoegd en notificaties zijn toegestaan. Apple's pushdienst (APNs) bewaart berichten kort als een toestel offline is, maar **garandeert niet** dat elk gemist bericht in een wachtrij blijft staan (zeker als er meerdere meldingen komen of de telefoon langer offline is, kan APNs oudere meldingen laten vallen). Ook als de app helemaal verwijderd of opnieuw geïnstalleerd is, is het oude push-abonnement verlopen.
- **Daarom is de nieuwe meldingenlijst (G1) het echte vangnet:** Elke melding wordt vóór of los van de pushlevering opgeslagen in de database. Mis je een melding op je iPhone of Android (offline, meldingen geweigerd, of telefoon uit), dan staat hij bij het volgende openen gewoon in de meldingenlijst onder het belletje.

---

## Keuzes die ik maakte
- **Belletje rechts in de mobiele bovenbalk (`#phone-header`):** Zo blijft het belletje met ongelezen-teller op elk mobiel tabblad bereikbaar, terwijl het Vandaag-scherm rustig blijft en `+1 Bier turven` boven de vouw blijft staan. Op de gedeelde huis-iPad en de MacBook-adminweergave is het belletje volledig verborgen.
- **Meldingenlijst via `SECURITY DEFINER`-functies i.p.v. brede tabel-SELECT:** Huisgenoten krijgen geen directe leestoegang op `sd_melding_logs` of `sd_agenda_melding_logs`; de nieuwe functies (`sd_get_mijn_meldingen`, `sd_mark_melding_gelezen`, `sd_mark_alle_meldingen_gelezen`) controleren zelf `sd_current_huisgenoot_id()` en `actief = true`, zodat niemand ooit meldingen van een andere huisgenoot ziet en inactieve huisgenoten niets ontvangen of zien.
- **Bestaande agenda-links ongemoeid laten:** De 4 nieuwe schakelaarkolommen op `sd_agenda_tokens` hebben als standaardwaarde *Huisactiviteiten* = aan, *Mijn huistaak* = aan, *Samen eten en woonkamer* = uit, *Verjaardagen* = uit. Bestaande links blijven daardoor na livegang exact hetzelfde teruggeven tot iemand zelf een schakelaar omzet.
- **Eetpolls en woonkamer in `.ics`:** Eetpolls worden als hele-dagafspraak (`Samen eten: ...`) geëxporteerd met maker en aantal Ja-stemmers in de omschrijving; woonkamerreserveringen worden als tijdblok (`Woonkamer: <naam>`) geëxporteerd, inclusief ondersteuning voor reserveringen die na middernacht doorlopen (`eind_volgende_dag`).

## Testresultaten
- Build: geen build-stap (`public/` is statisch HTML/CSS/JS).
- Syntax: `node --check` groen op alle `public/js/*.js`, `api/*.js`, `api/*/*.js` en `tests/mock/server.js`.
- Tests: **85 van 85 groen** (`npm test`) — 70 bestaande tests ongewijzigd groen + 15 nieuwe r05-tests; meldingen alleen met `dry_run` en gesimuleerde datums getest.
- Browsercontrole (mock-server `http://127.0.0.1:4173`):
  - **Mobiel 390×844 (donker & licht):** Vandaag met belletje (`3` ongelezen in donker; na openen van één huistaak-melding `2` in licht omdat `POST /__mock/reset` niet vanuit de sandbox-browser aangeroepen kon worden), Meldingenlijst (6 meldingen van Josse, geen melding van Lars, duidelijke ongelezen-stip en knop *Alles gelezen*), *Meer → Agenda op je telefoon* (groepen *Huis* & *Persoonlijk*, uitleg verversvertraging, `.ics`-download bevestigt dat na uitzetten *Mijn huistaak* en aanzetten *Verjaardagen* `CATEGORIES:Huistaak` verdwijnt en `CATEGORIES:Verjaardag` verschijnt).
  - **Inactieve huisgenoot (`?mock_role=huisgenoot_inactief`):** belletje verborgen (`isVisible() === false`).
  - **Huis-iPad (1024×768 & 1194×834, donker & licht) & MacBook Admin (1024×768 & 1194×834, donker & licht):** geen belletje, geen meldingenlijst, 4 MacBook-groepen intact.
  - Console-errors: `0`. Horizontale scroll: nee (`width <= viewport.width` overal).
- Screenshots: `docs/screenshots/r05/` (14 bestanden).

### Lokale mock-server starten (voor controle door Claude Code)
```bash
node tests/mock/server.js
```
Ondersteunt naast de bestaande rollen nu ook `?mock_role=huisgenoot_inactief` (inactieve gebruiker zonder belletje/meldingen), gevulde meldingen (3 ongelezen + 3 gelezen voor Josse, 1 voor Lars), agenda-voorkeur-RPC's en live `.ics`-uitvoer op `/api/agenda/<token>.ics`.

## Gewijzigde en nieuwe bestanden
- `supabase/migration_r05.sql` — additieve en idempotente SQL-migratie (`gelezen_op`, 4 voorkeurkolommen op `sd_agenda_tokens`, 5 `SECURITY DEFINER`-functies)
- `public/js/r05-logica.js` — pure logica voor meldingen-routering, sortering/limiet 30, agenda-voorkeuren en push-TTL per soort
- `public/js/r05-ui.js` — mobiel belletje met badge + meldingenlijst-subscherm (`SD.r05`)
- `public/js/api.js` — RPC-aanroepen voor meldingenlijst en agenda-voorkeuren
- `public/js/settings.js` — aan/uit-schakelaars (*Huis* en *Persoonlijk*) + verversvertraging-uitleg onder *Agenda op je telefoon*
- `public/js/app.js`, `public/index.html`, `public/sw.js` (`huize-simba-v9`), `public/css/style.css` — integratie belletje/meldingenlijst en stijlen in donker & licht thema
- `api/_push-helper.js`, `api/_notify-channel.js` — per-soort `TTL` en `urgency` meegeven aan `web-push`
- `api/notifications/cron.js`, `api/notifications/event.js` — inactieve huisgenoten uitsluiten (zonder wijziging van tijden of planning)
- `api/agenda/[token].js` — `.ics`-uitvoer filteren op de 4 schakelaars (inclusief *Samen eten*, *Woonkamer* en *Verjaardagen*)
- `tests/mock/server.js` — mockdata, `huisgenoot_inactief` en live `/api/agenda/<token>.ics`
- `tests/r05-sql-migratie.test.js`, `tests/r05-logica.test.js`, `tests/r05-agenda-ics.test.js`, `tests/r05-meldingen-h1-h4.test.js`, `tests/r05-ui-integratie.test.js` — 15 nieuwe tests
- `docs/screenshots/r05/*.png` — 14 screenshots
- `README.md`, `AGENTS.md`, `docs/r05-3-plan.md`, `docs/r05-4-rapport.md` — documentatie, plan en rapport

## Data en migraties
- `supabase/migration_r05.sql` — voegt `gelezen_op` toe aan `sd_melding_logs` en `sd_agenda_melding_logs`, voegt 4 voorkeurkolommen toe aan `sd_agenda_tokens`, en maakt 5 `SECURITY DEFINER`-RPC's (`sd_get_mijn_meldingen`, `sd_mark_melding_gelezen`, `sd_mark_alle_meldingen_gelezen`, `sd_get_or_create_agenda_token`, `sd_set_agenda_voorkeuren`) — **nog niet uitgevoerd**

## Wat niet lukte
- Alles wat Antigravity in ronde 05 zelf kon bouwen en testen is gelukt. Alleen `H2` (GitHub-workflow & `CRON_SECRET`) en `H3` (1 echte testmelding naar Josse) zijn volgens opdracht voor Claude Code bij de controle, en `POST /__mock/reset` kon tijdens de browser-sessie niet vanuit de afgeschermde browser-sandbox worden aangeroepen (het directe herladen na de eerste klik testte daardoor juist wel dat het markeren als gelezen en de schakelaarwijzigingen in de mock-server behouden bleven).

## Kon ik niet (voor Claude Code)
Claude Code probeert deze taken eerst zelf. Pas wat dan nog overblijft, gaat naar Josse.
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r05.sql` uitvoeren op echte database | — | mag niet op de echte database (regel in `AGENTS.md`) | Claude Code na controle |
| Eis H2: controleren of GitHub-workflow `huistaken-meldingen.yml` actief is, `CRON_SECRET` staat ingesteld en recente runs slagen | — | expliciete taak voor Claude Code (opdracht r05) | Claude Code bij de controle via `gh` CLI |
| Eis H3: één echte testmelding sturen alleen naar Josse zelf via het bestaande test-pad | — | Antigravity mag geen echte meldingen sturen (opdracht r05) | Claude Code bij de controle |
| Branch `r05-meldingenlijst-agenda-koppeling` mergen naar `main` | — | alleen Claude Code merget naar `main` (regel in `AGENTS.md`) | Claude Code na controle |

## Suggesties (niet gebouwd)
- Overweeg op langere termijn een automatische opschoning of archiefgrens in de database voor meldingen ouder dan bijv. 90 dagen (de app toont nu altijd netjes de laatste 30 per persoon, dus voor gebruikers maakt het geen verschil).
- Optioneel: Josse vragen of de huistaakherinnering op **dinsdag 12:00** blijft of naar maandagavond moet verhuizen (H1).
