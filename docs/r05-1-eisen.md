# Eisen ronde 05: meldingenlijst, agenda-koppeling en meldingen testen

*App: studentenhuis-dashboard (Huize Simba) · Datum: 10 december 2026 · Opgesteld door Claude Code als vervolg op ronde 04 (fase 3 uit `docs/r03-3-plan.md`). De eisen zijn letterlijk overgenomen uit `docs/r03-1-eisen.md`; de nummers blijven gelijk.*

## Afspraken voor deze ronde
- **Soort:** aanpassing (bestaande app, live op de telefoons van de huisgenoten)
- **Uitvoering:** in rondes. Deze ronde = fase 3, de laatste fase van het plan uit ronde 03.
- **Live zetten:** direct mergen (Claude Code merget naar `main` als alle controles goed zijn)
- **Branch:** `r05-meldingenlijst-agenda-koppeling`
- **Basis:** de indeling die in ronde 03 en 04 live is gegaan (Vandaag, Turven, Taken, Agenda, Meer; iPad Turven | Huistaken | Agenda + tandwiel; MacBook 4 groepen) en `docs/r03-0-onderzoek-ui.md` (ontwerpregels hoofdstuk 6 bindend).

## Doel
Huisgenoten missen geen melding meer (meldingenlijst in de app), kiezen zelf wat er in hun eigen agenda komt, en de bestaande huistaakmeldingen zijn aantoonbaar getest.

## Eisen (checklist)

### G. Meldingenlijst en agenda-koppeling
- [ ] **G1** Een belletje (op Vandaag of in de bovenbalk) opent een **meldingenlijst** met de laatste 30 meldingen die voor jou bedoeld waren (huistaak, verjaardag, nieuwe eetpoll en de bestaande soorten), met een indicator voor ongelezen. Een tik opent het bijbehorende onderdeel. — *klaar als:* een melding die je telefoon miste (app dicht, geen internet) staat bij het volgende openen alsnog in de lijst.
- [ ] **G2** Onder Meer → "Agenda op je telefoon" kies je met aan/uit-schakelaars welke onderdelen in je eigen agenda komen, logisch ingedeeld: **Huis** (Huisactiviteiten, Samen eten en woonkamer, Verjaardagen) en **Persoonlijk** (Mijn huistaak).
- [ ] **G3** De bestaande agenda-link blijft werken. Wat er nu al in zit (huisactiviteiten en je eigen taak) blijft aan; de nieuwe onderdelen staan **uit** tot je ze aanzet. Een wijziging werkt direct in de link zonder een nieuwe link te hoeven toevoegen (agenda-apps verversen zelf met vertraging; noem dat in de uitleg onder de schakelaars). — *klaar als:* uitzetten van "Mijn huistaak" haalt de taak uit de link-uitvoer; aanzetten van "Verjaardagen" voegt ze toe.

### H. Controleren en testen van meldingen (geen echte meldingen naar huisgenoten)
- [ ] **H1** Test met `dry_run` en gesimuleerde datums dat de bestaande huistaakmeldingen werken: maandag 09:00 krijgt iedereen met een taak (niet vrij) "Huistaak vandaag"; dinsdag 12:00 krijgt alleen wie nog **niet** is afgevinkt, vrijgesteld of vervangen een herinnering; vrijdag alleen de vuilnispersoon; een tweede run geeft geen dubbele meldingen. Josse verwacht een herinnering voor wie op maandag nog niets heeft afgevinkt: nu staat die op dinsdag 12:00. Meld in het rapport wat er precies gebeurt en pas de tijd **niet** aan zonder akkoord van Josse.
- [ ] **H2** *(Claude Code, bij de controle)* Controleer dat de planning echt draait: de GitHub-workflow `huistaken-meldingen.yml` is actief, `CRON_SECRET` staat als GitHub Secret, de laatste runs zijn geslaagd. (De planning staat niet in `vercel.json`; dat is bewust.)
- [ ] **H3** *(Claude Code, bij de controle)* Stuur één echte testmelding alleen naar Josse zelf via het bestaande test-pad.
- [ ] **H4** **Offline:** onderzoek hoe de pushlevering werkt als een toestel geen internet heeft (nu wordt geen bewaartijd ingesteld). Zet een zinnige bewaartijd (TTL) per soort melding en leg in het rapport in gewone taal uit wat er gebeurt op iPhone en Android. Beloof niets wat niet getest of onderbouwd is.

### Z. Algemeen
- [ ] **Z1** Alle bestaande functies blijven werken zoals nu (ook alles uit ronde 03 en 04). `npm test` groen, nieuwe tests voor de nieuwe logica (meldingenlijst, ICS-filter per schakelaar, TTL per soort, H1-scenario's).
- [ ] **Z2** Database-wijzigingen alleen in een nieuwe `supabase/migration_r05.sql`: additief en idempotent, alleen `sd_`, RLS aan, schrijven via `SECURITY DEFINER`-functies met `search_path`, uitvoerrechten expliciet ingetrokken voor `anon`/`authenticated` waar nodig. Een huisgenoot ziet alleen zijn eigen meldingen. Alleen Claude Code voert de migratie uit.
- [ ] **Z3** Elk gewijzigd of nieuw scherm gecontroleerd op 390x844, 1024x768 en 1194x834, donker en licht, zonder horizontale scroll en met 0 console-fouten. Screenshots in `docs/screenshots/r05/`. Breid de mock-server `tests/mock/server.js` uit zodat Claude Code dezelfde schermen kan naklikken.
- [ ] **Z4** Tijdens bouwen en testen gaan **geen echte meldingen of mails naar huisgenoten** (alleen `dry_run` en gesimuleerde datums).
- [ ] **Z5** `README.md` en `AGENTS.md` zijn bijgewerkt.

## Bijzondere situaties
- Inactieve huisgenoten krijgen geen meldingen en zien geen meldingenlijst.
- Meldingen gepauzeerd (pauzefunctie): er komen ook geen nieuwe items in de meldingenlijst.
- Huis-iPad: geen belletje en geen meldingenlijst (gedeeld toestel).
- Bestaande agenda-links van huisgenoten moeten na de update precies hetzelfde blijven geven tot iemand een schakelaar verandert.

## Stijl
- Zelfde sfeer, kleuren en thema's als nu; labels van 1 tot 2 Nederlandse woorden.

## Niet doen
- De tijd van de dinsdagherinnering niet aanpassen zonder akkoord van Josse.
- De live planning (`.github/workflows/huistaken-meldingen.yml`) en de Vercel Cron voor de maandafsluiting niet aanpassen of aanzetten.
- Geen zesde hoofdtab, geen nieuwe tabs op de iPad.
- Geen functies toevoegen die hier niet staan; ideeën onder "Suggesties" in het rapport.

## Randvoorwaarden
- **Data:** Supabase, gedeeld met de studiewebsite, alleen prefix `sd_`. De bestaande logtabellen (`sd_agenda_melding_logs` en de huistaak-meldinglog) mogen als bron voor de meldingenlijst dienen; voeg alleen additief toe (bijv. een kolom `gelezen_op` of een eigen `sd_`-tabel).
- **Techniek:** bestaande stack blijft (statische HTML/CSS/JS in `public/`, serverfuncties in `api/`, geen build-stap).

## Wat Josse (misschien) zelf moet doen
- Niets vooraf. Akkoord geven op een eventuele andere tijd voor de huistaakherinnering (H1) als hij dat wil.
