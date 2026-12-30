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
- **Taken & vuilnis (A, B):** nieuwe tabel `sd_taak_beurt_statussen` met unieke sleutel `(week_maandag, taak_id, beurt)` (`beurt` ∈ `'enkel' | 'maandag' | 'vrijdag'`). De status hangt aan taak + beurt, niet aan de persoon. App en meldingen bepalen de eigenaar altijd met `rooster-engine.js`. Alleen de database zelf (overzetten, oude app, ruil terugdraaien) gebruikt de SQL-functie `sd_r08_taak_eigenaren`; een test bewijst dat die hetzelfde uitrekent. De oude tabel `sd_taak_statussen` blijft staan voor weken vóór de startweek.
- **Meldingen (A5, C):** `api/notifications/cron.js` groepeert taken per persoon (maandag/dinsdag 1 melding), leest `sd_taak_beurt_statussen` voor dinsdag (`enkel` en `maandag`), vrijdag (`vrijdag`) en zaterdag (`vrijdag` van de vorige week, nieuwe soort `'zaterdag_vuilnis'`). Uitwerking onder "Meldingen precies".
- **Prijs met ingangsdatum (D):** nieuwe tabel `sd_prijswijzigingen` (oude en nieuwe prijs, ingangsmoment en per gewijzigde turf de oude `prijs_centen`). Drie RPC's (`sd_r08_preview_prijswijziging`, `sd_r08_wijzig_prijs`, `sd_r08_undo_prijswijziging`), hulpfunctie `sd_r08_prijs_op_moment` voor nieuwe turven, en een trigger die ook een directe prijswijziging buiten de RPC vastlegt. Uitwerking onder "Prijs precies".
- **Anytimers in huis (E):** alleen-lezen tabel `.wiewie` in een bestaand `SD.dsUi.openPanel` achter de knop "Anytimers in huis" op de telefoon (ook als je zelf geen anytimers hebt).
- **Onderste balk iPhone (F):** eerst de oorzaak, dan de oplossing. Uitwerking onder "Onderste balk precies". Geen vaste pixelcorrectie.

## Fases
- Fase 1 (deze ronde, alles in één keer): A1–A5, B1–B6, C1–C6, D1–D9, E1–E5, F1–F2, G1.

## Aanpak in gewone taal
Ik bouw de ronde in vijf kleine stappen die steeds direct getest en gecommit worden. Eerst leg ik de database-uitbreiding (`migration_r08.sql`) en de gedeelde rekenregels vast, inclusief terugval voor telefoons met de oude app en een migratietest. Daarna pas ik de schermen voor losse taken en de twee vuilnisbeurten aan (telefoon, huis-iPad en Beheer) plus de meldingen op ma/di/vr/za. Vervolgens bouw ik de prijs met ingangsdatum en 6 seconden ongedaan maken in Beheer, en tot slot het alleen-lezen anytimer-overzicht en de vaste onderste balk op de telefoon. Elke stap werkt de mock-server en tests mee bij.

## Stappen
| # | Stap | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 1 | SQL-migratie + mock-server | A1–A3, B2–B5, C5, D2–D9 | `supabase/migration_r08.sql`, `tests/mock/server.js`, `tests/db/r08-draaien.sh`, `tests/db/r08-test.sql`, een test die SQL- en JS-eigenaar vergelijkt | `npm test` + migratie twee keer in Docker (opzet van `r07-draaien.sh`; Docker draait op deze Mac) |
| 2 | Taken los & vuilnis twee keer | A1–A4, B1–B6, C6 | `public/js/rooster-engine.js` (alleen dagregels erbij), `r06-logica.js`, `api.js`, `huistaken.js`, `vandaag.js`, `macbook.js`, `api/notifications/event.js`, `public/css/app.css` | `npm test` + browser 390/iPad/1440 |
| 3 | Meldingen ma/di/vr/za + meldingenlijst | A5, C1–C5 | `api/notifications/cron.js`, `public/js/r05-logica.js` (TTL, doel, label), `public/js/r05-ui.js` (`iconForSoort`) | `npm test` (alleen `dry_run` en gesimuleerde datums) |
| 4 | Prijs met ingangsdatum in Beheer | D1–D9 | `public/js/api.js`, `macbook.js`, `ds-ui.js` (`maxIso` in `mountCalendar`), `public/css/app.css` | `npm test` + browser 1440 licht/donker |
| 5 | Anytimers in huis + onderste balk + afronden | E1–E5, F1–F2, G1 | `public/js/anytimers.js`, `app.js`, `public/css/app.css`, `public/index.html`, `public/sw.js` (cache naar `huize-simba-v12`), `DESIGN.md`, `README.md`, `AGENTS.md` (kort: ronde 08) | `npm test` + browser 390 & 320 licht/donker + screenshots |

## Data (Supabase)
- **Nieuwe tabellen (prefix `sd_`, RLS aan):**
  - `sd_taak_beurt_statussen` (`week_maandag, taak_id, beurt, status, gedaan_door_huisgenoot_id, bron, notitie, afgevinkt_op, updated_at`, uniek op `(week_maandag, taak_id, beurt)`). Geen rij = open. Iedereen leest, direct schrijven alleen admin, de rest via `SECURITY DEFINER`-RPC. Zet de tabel in de publicatie `supabase_realtime` (alleen als hij er nog niet in staat) en luister ernaar in `subscribeRealtime`; `sd_taak_statussen` staat daar op productie niet in.
  - `sd_prijswijzigingen` (`id, product_id, oude_prijs_centen, nieuwe_prijs_centen, geldt_vanaf timestamptz, oude_turf_prijzen jsonb, aangemaakt_op, ongedaan_op`, plus een oplopend volgnummer voor "laatst opgeslagen"). Alleen admin leest. Niemand schrijft rechtstreeks.
- **Startweek:** sleutel `r08_startweek` in `sd_instellingen` = taakweek waarin de migratie voor het eerst draait, met `ON CONFLICT DO NOTHING`. Weken vóór de startweek blijven zoals ze zijn: oude tabel, status per persoon, geen vrijdagregel, geen zaterdagmelding.
- **Overzetten, precies één keer:** alleen in de run die de startweek aanmaakt. Een tweede run zet niets meer over; anders zou hij na een ruil een andere taak afvinken. Voor de startweek en later krijgt elke echte taak van de persoon zijn oude status (met `gedaan_door`, `bron`, `notitie` en tijd). Bij vuilnis alleen `maandag`; bij `vrijgesteld` ook `vrijdag`, want dan kwam er al geen vrijdagmelding.
- **`sd_r08_taak_eigenaren(p_week_maandag)`** geeft `(taak_id, huisgenoot_id)` volgens precies de stappen van `computeWeekAssignments`: diagonaal, actieve vaste ruilen (`vanaf_week`, volgorde `created_at`), weekruilen op `created_at`, overdrachten op `created_at` met controle op `van_huisgenoot_id`. Niet-ongedane rijen, VRIJ-rijen tellen wel mee in de diagonaal. `cron.js` haalt vaste ruilen nu zonder volgorde op: voeg `order=created_at.asc` toe.
- **Afvinken:**
  - `sd_r08_toggle_taak_beurt(p_week_maandag, p_taak_id, p_beurt, p_gedaan, p_bron, p_huisgenoot_id)`. `p_huisgenoot_id` is wie de app als eigenaar toont. Klopt dat niet meer door een ruil, dan weigert de server: "Deze taak is net geruild. Kijk nog een keer." De beurt moet bij de taak horen (vuilnis alleen maandag/vrijdag, andere taken alleen enkel, VRIJ nooit).
  - Dagen, in Amsterdamse tijd, voor afvinken én terugzetten: `maandag` zondag t/m vrijdag, `vrijdag` donderdag t/m zondag erna, `enkel` vanaf zondag zonder einde, zoals nu. De beheerder mag altijd.
  - `sd_r08_checker_update_beurt(p_week_maandag, p_taak_id, p_beurt, p_status, p_gedaan_door_id, p_notitie, p_bron)`. "Gedaan" en "Door een ander" volgen dezelfde dagen. "Vrij" en "Nog open" mogen eerder, maar niet na de laatste dag. De beheerder mag altijd.
- **Oude app:**
  - `sd_toggle_taak_status` én `sd_checker_update_status` houden dezelfde parameters. Vóór de startweek: ongewijzigd. Vanaf de startweek: bij precies 1 echte taak schrijven ze in de nieuwe tabel (vuilnis → `maandag`, met de dagregels van hierboven), anders weigeren ze: "Je hebt meer dan één taak. Sluit de app en open hem opnieuw." (bij 0 taken: "Je hebt deze week geen taak.").
  - `sd_get_huistaken_state` houdt alle velden. Vanaf de startweek wordt `statussen` afgeleid uit de nieuwe tabel in de oude vorm: 1 taak → die status (vuilnis → `maandag`); 2+ taken → alleen `gedaan` als alles klaar is, anders `open`. Zonder dit lijkt afvinken op een oude telefoon niets te doen.
  - Nieuw in de state: `beurt_statussen` (zelfde weken als `statussen` nu, plus de vorige week) en `r08_startweek`. Ruilen en overdrachten van de vorige week zitten er al in (−84 dagen), dus geen extra velden daarvoor.
- **Ruil aanpassen of terugdraaien:** `sd_r06_request_ruil_aanpassing`, `sd_r06_respond_ruil_aanpassing` en `sd_r06_admin_undo_ruil` kijken vanaf de startweek naar de nieuwe tabel. Bij een overdracht op `(week, taak_id)`. Bij `sd_taak_ruilen` (kent geen taak) op de taken die `sd_r08_taak_eigenaren` nu aan de twee ruilers geeft. Eén gedane beurt telt als gedaan, zoals nu. Bouw voort op de tekst in `migration_r06.sql`; die is gelijk aan productie. `canRequestRuilAanpassing` in `r06-logica.js` volgt dezelfde regel, zodat de app geen knop toont die de server weigert.
- **Prijs:** `sd_r08_preview_prijswijziging`, `sd_r08_wijzig_prijs`, `sd_r08_undo_prijswijziging` (controleren zelf `sd_is_admin()`), `sd_r08_prijs_op_moment` (intern, geen rechten voor `anon`/`authenticated`) en een trigger op `sd_producten`. `sd_add_turf` en `sd_add_activiteit_turf`: neem de laatste versie uit `migration_r02.sql`, alleen de prijsregel verandert. `sd_admin_correctie_turf` boekt altijd op nu en blijft gelijk.
- `sd_melding_logs_soort_check`: de volledige lijst uit `migration_ronde_2.sql` plus `'zaterdag_vuilnis'`.
- **`sd_close_month` niet aanpassen.** De eerste echte afsluiting is op 1 januari 2027.
- **Rechten:** elke nieuwe functie `SECURITY DEFINER` met `SET search_path = public`, eerst `REVOKE ... FROM PUBLIC`, dan alleen de nodige `GRANT`. Nooit `current_user` als rechtencontrole.
- **Migratiebestand:** `supabase/migration_r08.sql`, in één transactie, additief en twee keer te draaien. Niet uitgevoerd op de echte database.
- **Zonder migratie:** ontbreekt de RPC (`SD.api.isMissingRpcError`) of `beurt_statussen`, dan werkt de app zoals nu, per persoon. De cron valt alleen terug op de oude tabel als de nieuwe tabel echt niet bestaat. Bij elke andere fout stopt hij: liever geen herinnering dan een verkeerde.

## Schermen precies (A, B, C6)
- Eén gedeelde rekenfunctie in `r06-logica.js` geeft per week alle taakregels: taak, beurt, eigenaar, status, of de knop mag, en de tekst als het nog niet mag. Alle schermen uit A2 gebruiken die, ook "x van 7 klaar".
- Eén gedeelde afvinkfunctie voor Mijn taak, taakpaneel en iPad. Na "Gedaan" stuurt die de checkermelding met taak en beurt ("vuilnis van vrijdag"), naar de checker van de week van die beurt. Nu stuurt de knop op Mijn taak niets; dat hoort bij C6. Bij "Toch niet gedaan" komt er geen melding.
- Vorige week (B5) alleen op zaterdag en zondag, en alleen als die week de startweek of later is.
- Na afvinken van de vorige week de huidige week herladen (`loadState(null)`), anders springt het scherm naar de vorige week.
- Nieuwe taak op zaterdag: "Afvinken kan vanaf zondag", zoals nu. Teksten en opmaak uit `r08-ontwerp.html`.

## Meldingen precies (A5, C)
- Bestaande `dedup_key`'s blijven: `maandag:`, `dinsdag:` en `vrijdag:<week>:<persoon>`. Zo krijgt ook op de dag van livegang niemand iets dubbel. Nieuw: `zaterdag:<week van de vrijdagbeurt>:<persoon>`.
- Maandag: één melding met al iemands taken, ook als er al iets is afgevinkt (zoals nu). Dinsdag: alleen de open taken, bij vuilnis alleen de maandagbeurt. Bij één taak blijven titel en tekst zoals nu; het `taak`-veld in de uitvoer blijft bestaan.
- Zaterdag: ruilen, overdrachten en statussen van de **vorige** week ophalen en daarmee de eigenaar bepalen. Niet als die week vóór de startweek ligt. Uur: `vrijdag_uur` uit de instellingen. Geen wijziging aan `vercel.json` of de GitHub-reserve: die draaien al dagelijks.
- Is vuilnis na de vrijdagmelding geruild, dan gaat zaterdag naar de nieuwe eigenaar.

## Prijs precies (D)
- **Volgorde binnen `sd_r08_wijzig_prijs`:** (1) `LOCK TABLE public.sd_maandoverzichten IN ACCESS EXCLUSIVE MODE`; (2) product `FOR UPDATE`; (3) datum controleren; (4) turven aanpassen, wijziging vastleggen, productprijs zetten. `sd_close_month` leest die tabel als eerste, dus afsluiten en prijs wijzigen kunnen nooit door elkaar lopen, zonder die functie aan te raken. Undo gebruikt dezelfde volgorde.
- **Vroegste dag:** de Amsterdamse datum van het laatste `periode_eind`. Dat is al de 1e van de volgende maand, dus er komt geen dag bij. Nog geen afgesloten maand, zoals nu op productie: de 1e van de maand van de oudste turf in huis, of van deze maand als er geen turven zijn. Het voorbeeld geeft `vroegste_dag` en `vandaag` terug; de kalender gebruikt die als `minIso` en `maxIso`.
- **Welke turven:** alles van dat drankje met `created_at` ≥ 00:00 Amsterdam op die dag, inclusief huisactiviteiten en correcties, waarvan de prijs verschilt. Ongedaan gemaakte turven blijven met rust.
- **Welke prijs geldt op een moment** (`sd_r08_prijs_op_moment`): de laatst opgeslagen, niet ongedane wijziging met `geldt_vanaf` ≤ moment. Is die er niet, dan de `oude_prijs` van de eerst opgeslagen wijziging. Zijn er geen wijzigingen, dan de productprijs. Roep hem aan ná de `FOR UPDATE` op het product.
- **Prijs buiten de RPC** (een oud Beheer-tabblad): de trigger legt die vast met `geldt_vanaf` = nu. De RPC's zetten de trigger voor hun eigen wijziging uit met een instelling binnen de transactie. Zonder trigger krijgt een nieuwe turf daarna de verkeerde prijs.
- **Opslaan in Beheer:** eerst de prijs-RPC, daarna de andere velden. Wordt de prijs geweigerd, dan verandert er niets. `adminSaveProduct` stuurt bij een bestaand drankje geen `prijs_centen` meer mee, ook niet bij "Uit gebruik". Een nieuw drankje gaat zoals nu, zonder "Geldt vanaf". Ontbreekt de migratie nog, dan zoals nu en zonder "Geldt vanaf".
- **D7:** prijs gelijk en datum vandaag = geen RPC, geen wijziging, geen turf. De RPC doet in dat geval zelf ook niets. Is de datum niet aangeraakt, dan stuurt de app `null` en bepaalt de server wat vandaag is (na middernacht).
- **Prijs gewijzigd, datum vandaag:** ook de turven van vandaag krijgen de nieuwe prijs (D3).
- **Voorbeeld (D5):** aantal = som van `aantal`, bedrag = som van `aantal × (nieuw − oud)`, zelfde selectie als het opslaan. "Er verandert niets" alleen als er 0 rijen zijn. Een laat antwoord op een eerdere keuze mag een nieuwere keuze niet overschrijven.
- **Ongedaan maken (D8):** alleen de laatste wijziging van dat drankje, één keer, tot 2 minuten na opslaan (de knop zelf staat 6 seconden). Weigeren als er een maand is afgesloten waar deze turven in vallen. Turven uit de lijst krijgen precies hun oude prijs terug. Turven die er na het opslaan bijkwamen, krijgen `sd_r08_prijs_op_moment` van na het terugdraaien. Ook de andere velden blijven zoals opgeslagen: alleen de prijs gaat terug.

## Onderste balk precies (F)
- Vermoeden, nog niet bewezen: op een iPhone met de app op het beginscherm en `black-translucent` is het venster bij het openen even te klein. De vaste balk en `100dvh` rekenen dan met die te kleine hoogte, tot er iets herberekend wordt (`window.scrollTo` bij een andere tab).
- Onderzoek dit eerst: wat verschilt er tussen het openen op Vandaag en een tabwissel (`setPhoneView`, `min-height: 100dvh`, `position: fixed`, `interactive-widget`, `viewport-fit`)? Schrijf op wat zeker is en wat een vermoeden blijft.
- De eerder gekozen `position: fixed; inset: 0` op `.phone-shell` lost dat niet vanzelf op: die rekent met hetzelfde te kleine venster. Kies een opzet waarin de hoogte daar niet van afhangt (bijvoorbeeld hoogte via `html`/`body` met `100vh` in de geïnstalleerde app), met de balk als gewone laatste rij en daarboven een gebied dat zelf scrolt.
- Gaat het scrollen naar een intern gebied, pas dan ook aan: `window.scrollTo` in `setPhoneView` (elke tab begint bovenaan), de ruimte van 92px onder de inhoud, de plek van de melding onderaan, panelen, en de fallback in een gewone browser.
- Alleen de telefoon. `html.ds-wall` en `html.ds-desk` mogen niet veranderen. Haal `interactive-widget=resizes-content` alleen weg als het onderzoek daar een reden voor geeft, en controleer dan een invoerveld in een paneel.

## Lastige regels uitgewerkt
| Eis | Situatie halverwege | Wat verandert er | Uitkomst ervoor → erna | Vastgelegd of steeds berekend | Test |
|---|---|---|---|---|---|
| A1, A3 | Week ma 28 dec: Josse heeft Badkamer én Woonkamer, beide `open`. | Josse vinkt Badkamer af. | Badkamer `open`, Woonkamer `open` → Badkamer `gedaan`, Woonkamer blijft `open` (ook na herladen en bij Checken/Beheer). | Status vastgelegd per `(week_maandag, taak_id, beurt)`; taakeigenaar steeds berekend via `rooster-engine`. | Unit- + DB-test: 2 taken, 1 afvinken, herladen. |
| B2, B3, B5 | Week ma 28 dec: Josse heeft Vuilnis; `maandag` is `gedaan` op zo 27 dec, `vrijdag` is nog `open`. | Klok gaat naar za 2 jan (`getTaskWeekMonday` = ma 4 jan, nieuwe week met Annabel op Vuilnis). | Vr 1 jan: Vuilnis staat op "1 van 2" (telt niet mee in "x van 7 klaar"). Za 2 jan: Josse ziet "Vorige week: Vuilnis (vrijdag)" en kan t/m zo 3 jan 23:59 afvinken én terugdraaien. Ma 4 jan: regel weg, blijft `open`. Annabel kan haar eigen vrijdag pas vanaf do 7 jan. | Beurtstatus vastgelegd op `week_maandag = 2026-12-28`, `beurt = 'vrijdag'`; venster en zichtbaarheid berekend op Amsterdam-datum. | Unit- + DB-test: za 2 jan, zo 3 jan (ook "Toch niet"), ma 4 jan (server weigert). |
| B + Ruil | Week ma 28 dec: Josse heeft Vuilnis en vinkt `maandag` af op ma 28 dec. | Op wo 30 dec ruilt Josse Vuilnis (hele taak) met Lars. | Ervoor: Josse heeft Vuilnis (`maandag=gedaan, vrijdag=open`). Erna: Lars heeft Vuilnis; `maandag` blijft `gedaan`, `vrijdag` is `open` voor Lars en vr/za-meldingen gaan naar Lars. | Status blijft op `(2026-12-28, vuilnis, maandag)`; eigenaar berekend uit rooster + ruil. | Unit- + cron-test: maandag gedaan, daarna ruil naar Lars. |
| A5, C1–C5 | Week ma 28 dec: Josse heeft Badkamer (`gedaan`) en Vuilnis (`maandag=open, vrijdag=open`). | Di 29 dec 17:00 cron draait 2×; daarna za 2 jan 17:00 cron draait 2× met `vrijdag=open`. | Di: 1 melding aan Josse met alléén Vuilnis (niet Badkamer), 2e run overgeslagen (`dedup_key`). Za: 1 melding `'zaterdag_vuilnis'` aan Josse (eigenaar van 28 dec, niet Annabel), ook zichtbaar in meldingenlijst; 2e run overgeslagen. | Verzonden meldingen vastgelegd in `sd_melding_logs` (`dedup_key`); open beurten steeds berekend uit `sd_taak_beurt_statussen`. | Cron-tests (dry_run) op ma, di, vr, za + dubbele run. |
| D2–D6, D8 | Bier staat op € 0,40; in dec zijn 10 turven op 10–19 dec (€ 0,52), 5 op 23–25 dec (€ 0,40), 2 op huisactiviteit 24 dec (€ 0,40), 1 ongedaan gemaakte turf (€ 0,52). Nov is afgesloten. | Op 29 dec zet admin Bier op € 0,45 vanaf 15 dec; tikt binnen 6s "Ongedaan maken". | Preview toont alleen actieve turven ≥ 15 dec met andere prijs (niet de ongedane). Na opslaan: 10–14 dec blijft € 0,52; ≥ 15 dec (incl. activiteit en € 0,40-turven) wordt € 0,45. Na "Ongedaan maken": elke turf exact terug naar eigen oude prijs (€ 0,52 resp. € 0,40) en product terug naar € 0,40. Datum in nov wordt geweigerd. | Turfprijzen vastgelegd in `sd_turven.prijs_centen`; snapshot in `sd_prijswijzigingen.oude_turf_prijzen`; totalen/maandafsluiting steeds berekend uit `sd_turven`. | DB- + unit-test: 3 prijzen, activiteit, ongedane turf, undo, afgesloten maand, niet-admin. |
| D + Offline | Bier was € 0,52, op 29 dec gewijzigd naar € 0,45 vanaf 20 dec. | Op 30 dec komt offline turf binnen met `client_created_at` = 18 dec 21:00; tegelijk turft iemand live op 29 dec tijdens opslaan. | Offline turf van 18 dec krijgt € 0,52 (vóór ingangsdatum 20 dec); live turf tijdens opslaan wacht op `FOR UPDATE`-lock en krijgt € 0,45. | Prijsgeschiedenis vastgelegd in `sd_prijswijzigingen`; geldende prijs op `created_at` berekend door `sd_r08_prijs_op_moment`. | DB-test: offline turf vóór en na ingangsdatum. |
| Livegang | Wo 30 dec: Josse heeft Badkamer en Woonkamer, oude app zette hem op `gedaan`; Lars heeft Vuilnis, `gedaan`. | Migratie draait. Do 31 dec ruilen Josse en Lars. De migratie draait nog een keer. | Na run 1: Badkamer en Woonkamer `gedaan`, Vuilnis maandag `gedaan`, vrijdag `open`. Na de ruil en run 2 precies hetzelfde. Week van 21 dec onveranderd. | Startweek en overgezette statussen vastgelegd; eigenaar berekend. | DB-test. |
| D gestapeld | Bier € 0,52; € 0,40 vanaf 23 dec; daarna € 0,45 vanaf 20 dec. | Offline turven van 18, 21 en 24 dec komen binnen. Daarna de laatste wijziging ongedaan. | 18 dec € 0,52, 21 dec € 0,45, 24 dec € 0,45. Na ongedaan maken: 18 en 21 dec € 0,52, 24 dec € 0,40, product € 0,40. | Wijzigingen vastgelegd; prijs op een moment berekend. | DB-test. |
| D tussendoor | Bier € 0,40, wijziging naar € 0,45 vanaf 20 dec opgeslagen. | Binnen 6 seconden turft iemand; dan "Ongedaan maken". Later zet een oud tabblad de prijs direct op € 0,50. | De nieuwe turf gaat van € 0,45 naar € 0,40. Na de directe wijziging krijgt een nieuwe turf € 0,50. | Trigger legt de directe wijziging vast. | DB-test. |

## Keuzes en aannames
- **Nieuwe tabel in plaats van `sd_taak_statussen` ombouwen:** voorkomt brekende constraint-wijzigingen op een live database terwijl oude telefoons nog actief zijn. De lopende week wordt één keer overgezet (`vuilnis` → `maandag`).
- **Oude app met 2 taken:** de oude functies weigeren met een duidelijke melding, zodat een oude telefoon nooit een tweede taak meevinkt en ook niet vastloopt.
- **Zaterdagmelding tijdstip (C4):** hetzelfde uur als vrijdag (nu 17:00), via de bestaande dagelijkse planning.
- **D7 zonder prijswijziging:** Beheer slaat dan alleen de andere velden op.
- **F1/F2 onderste balk:** de opzet volgt uit het onderzoek. Echte iPhone-controle blijft voor Josse na livegang (zoals in de eisen).

## Wat ik niet kan doen
- Migratie `supabase/migration_r08.sql` uitvoeren op de echte Supabase-database (doet Claude Code na controle).
- F1 op een fysieke iPhone als PWA op het beginscherm controleren (doet Josse na livegang).
- Een echte maandafsluiting draaien. In de losse testdatabase mag `sd_close_month` wel, want die staat los van de echte.

## Plancontrole
*Claude Code, 29 december 2026. Er is niets gebouwd en er zijn geen tests gedraaid. De echte database is alleen gelezen.*

**Oordeel: akkoord na aanpassing.** De opzet (status per taak en beurt, prijs met geschiedenis) klopt en dekt alle eisen. De uitwerking had gaten; die staan nu in het plan.

**Wat ik veranderde en waarom**
1. **Overzetten precies één keer, met een startweek.** Een tweede run van de migratie na een ruil zou de verkeerde taak afvinken, en oude weken konden een vrijdagregel of zaterdagmelding krijgen.
2. **De database kan nu zelf uitrekenen wie welke taak heeft.** Het plan had dat nodig voor overzetten, de oude app en ruilen terugdraaien, maar er was geen functie voor.
3. **De oude app compleet.** De oude checkerfunctie ontbrak, en de oude app las een tabel die niet meer werd bijgewerkt: afvinken leek dan niets te doen.
4. **Dagregels gelden ook voor de checker,** en `enkel` houdt geen einddatum, zoals nu. Het plan maakte dat ongevraagd strenger.
5. **De checkermelding komt bij elke afvinkknop.** Op Mijn taak wordt hij nu niet verstuurd. `event.js` en `r05-ui.js` stonden niet in de stappen.
6. **Prijsregel eenduidig,** ook bij gestapelde wijzigingen, een prijs die buiten de nieuwe functie om is gezet, en turven tussen opslaan en ongedaan maken.
7. **Prijs wijzigen en maand afsluiten kunnen niet door elkaar lopen,** zonder `sd_close_month` aan te raken vlak voor de eerste echte afsluiting.
8. **Vroegste dag als er nog geen maand is afgesloten.** Dat is nu zo op productie en stond nergens.
9. **Onderste balk: eerst de oorzaak.** De gekozen oplossing had waarschijnlijk hetzelfde probleem gehouden.

**Deze tests moeten er zeker komen**
- Eigenaar in SQL en in `rooster-engine.js` gelijk over minstens 26 weken, met vaste ruilen, weekruilen, overdrachten en iemand met 0 en 2 taken.
- Migratie twee keer, met een ruil ertussen. Livegang op woensdag en op zaterdag.
- Afvinken op zo 27, wo 30 en do 31 dec, vr 1, za 2, zo 3 en ma 4 jan, voor huisgenoot, checker en beheerder.
- Oude functies met 0, 1 en 2 taken, en wat de oude app daarna terugleest.
- Ruil terugdraaien met een gedane taak, en met een gedane taak die níét in de ruil zit.
- Meldingen op ma, di, vr en za, elk twee keer, met 2 taken en na een ruil. Nieuwe tabel bestaat niet: terugval. Andere fout: niets versturen.
- Checkermelding vanaf Mijn taak, taakpaneel en iPad, met "vuilnis van vrijdag".
- De drie prijsregels uit de tabel (D gestapeld, D tussendoor, D2–D8), plus: rond middernacht en 1 januari, geen afgesloten maand, wel een afgesloten maand, niet-beheerder.
- Tegelijk, met twee verbindingen in de testdatabase: turven tijdens een prijswijziging, en afsluiten tijdens een prijswijziging.
- Maandtotaal, eigen deel, jaaroverzicht en maandafsluiting tot op de cent gelijk na een prijswijziging met huisactiviteit.
- App en cron zonder migratie blijven werken zoals nu.

**Voor livegang (Claude Code):** migratie en merge direct na elkaar en niet rond 17:00, want de oude cron leest de oude tabel. Niet tijdens de maandafsluiting van 1 januari.
