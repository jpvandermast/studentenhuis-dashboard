# Eisen ronde 04: verjaardagen, samen eten, woonkamer en boodschappen

*App: studentenhuis-dashboard (Huize Simba) · Datum: 10 december 2026 · Opgesteld door Claude Code als vervolg op ronde 03 (fase 2 uit `docs/r03-3-plan.md`). De eisen zijn letterlijk overgenomen uit `docs/r03-1-eisen.md`; de nummers blijven gelijk.*

## Afspraken voor deze ronde
- **Soort:** aanpassing (bestaande app, live op de telefoons van de huisgenoten)
- **Uitvoering:** in rondes. Deze ronde = fase 2. Fase 3 (G1–G3, H1–H4) volgt daarna in ronde 05.
- **Live zetten:** direct mergen (Claude Code merget naar `main` als alle controles goed zijn)
- **Branch:** `r04-verjaardagen-eten-woonkamer-boodschappen`
- **Basis:** `docs/r03-0-onderzoek-ui.md` (ontwerpregels hoofdstuk 6 bindend) en de indeling die in ronde 03 live is gegaan (Vandaag, Turven, Taken, Agenda, Meer; iPad Turven | Huistaken | Agenda + tandwiel; MacBook 4 groepen).

## Doel
Vier nieuwe onderdelen in de bestaande indeling: verjaardagen, samen eten (poll), woonkamer reserveren en een boodschappenlijst, met de koppelingen op Vandaag, in Agenda (+ Toevoegen), onder Meer, op de huis-iPad en in het adminpaneel. Zonder nieuwe hoofdtabs en zonder dat een bestaande functie verdwijnt.

## Gebruikers en apparaten
- 11 huisgenoten, bijna allemaal op de **telefoon** (390x844, PWA, donker en licht thema).
- Gedeelde **huis-iPad** (1024x768 en 1194x834, altijd aan, geen persoonlijke login, patroon "Wie ben je?").
- **MacBook** alleen voor de beheerder (admin).

## Eisen (checklist)

### B. Indeling: aanvullingen op ronde 03
**Telefoon**
- [ ] **B2** (aanvulling) Op **Vandaag** komen erbij: open eetpolls in *Openstaande acties* en de kaart *Boodschappen* (aantal open items, veld om snel iets toe te voegen, link "Alles bekijken"). De rest van Vandaag (ronde 03) blijft zoals het is. — *klaar als:* op 390x844 zie je zonder scrollen nog steeds minimaal de openstaande acties en de turfknop.
- [ ] **B5** **Agenda** behoudt **Maand | Lijst | Datumprikker** (3). Bovenaan staat één knop **+ Toevoegen** met de keuze: *Activiteit*, *Woonkamer reserveren*, *Samen eten*.
- [ ] **B6** (aanvulling) Onder **Meer → Overzichten** komen erbij: *Boodschappenlijst* en *Mijn verjaardag*.
- [ ] **B7** Het is overal mogelijk de Boodschappenlijst te openen: vanaf de Vandaag-kaart en vanuit Meer. Er komt geen zesde hoofdtab.

**Huis-iPad**
- [ ] **B11** De iPad toont in de Agenda ook verjaardagen, samen-eten-polls en woonkamerreserveringen. Verjaardagen en polls zijn daar **alleen lezen** (antwoorden op een poll kan op de telefoon).
- [ ] **B14** Op de iPad kun je **aanmaken** zonder eigen tab: in de Agenda staat een knop **+ Toevoegen** met *Activiteit*, *Woonkamer reserveren* en *Samen eten*, elk via het bestaande "Wie ben je?" (met de 60-seconden-reset) en met dezelfde velden en regels als op de telefoon (D1 en E1 tot en met E3). — *klaar als:* op de iPad kies je je naam, maak je een woonkamerreservering en een poll, en ze staan direct in de agenda met jouw naam als maker.
- [ ] **B15** Op de iPad voeg je **boodschappen toe** zonder eigen tab: een knop **Boodschappen** op het Turven-startscherm (bijvoorbeeld in de linker zijbalk bij "Turven voor huisactiviteit") opent een venster met de lijst en een toevoegveld (product en optioneel aantal), via "Wie ben je?". Op de iPad is de lijst alleen te bekijken en aan te vullen; afvinken kan op de telefoon. — *klaar als:* een product dat je op de iPad toevoegt staat direct op de telefoons, met jouw naam erbij.
- [ ] **B16** De iPad-acties in B14 en B15 gebruiken het bestaande iPad-patroon: de gekozen huisgenoot is de maker, een inactieve huisgenoot wordt geweigerd, en de serverkant controleert dat. Er komen geen nieuwe tabs of persoonlijke schermen op de iPad.

**MacBook (admin)**
- [ ] **B13** De admin kan de verjaardag van een huisgenoot invullen of wijzigen (bij Huisgenoten & accounts) en kan eetpolls, woonkamerreserveringen en boodschappen verwijderen.

### C. Verjaardagen
- [ ] **C1** Een huisgenoot zonder ingevulde verjaardag krijgt bij het openen van de app (telefoon) een pop-up "Wanneer ben je jarig?" met **dag en maand** (geen jaar). De pop-up komt terug bij elke keer openen tot hij is ingevuld, en verdwijnt daarna voorgoed. — *klaar als:* nieuwe huisgenoot ziet hem, na opslaan niet meer, ook niet na herladen of op een ander toestel.
- [ ] **C2** Je kunt je eigen verjaardag later wijzigen onder Meer ("Mijn verjaardag").
- [ ] **C3** Alle verjaardagen staan **elk jaar terugkerend** in de agenda (Maand en Lijst) en zijn herkenbaar als verjaardag. 29 februari mag; in een jaar zonder 29 februari wordt 28 februari gebruikt (noteer dit als aanname).
- [ ] **C4** Op de dag zelf om **10:00 (Amsterdam)** krijgen alle actieve huisgenoten **behalve de jarige** een melding "Vandaag is <naam> jarig". Per verjaardag en per jaar maximaal één melding per persoon. — *klaar als:* getest met een gesimuleerde datum zonder echte meldingen: 10 ontvangers, de jarige niet, tweede run geeft geen dubbele melding.
- [ ] **C5** Alleen ingevulde verjaardagen leiden tot meldingen en agenda-items. Een ongeldige datum (zoals 31 februari) wordt geweigerd met een duidelijke tekst.

### D. Samen eten (poll)
- [ ] **D1** Via Agenda → + Toevoegen → *Samen eten* maakt een huisgenoot een poll met een **datum** (verplicht, niet in het verleden) en optioneel **wat** er gegeten wordt (maximaal 80 tekens).
- [ ] **D2** Elke huisgenoot kan antwoorden met **Ja, Nee of Misschien** en dit tot en met de dag zelf wijzigen. De maker staat standaard op Ja (noteer als aanname).
- [ ] **D3** Bij het aanmaken krijgen alle actieve huisgenoten **behalve de maker** een melding. Er komt **geen herinnering** voor wie niet reageert.
- [ ] **D4** Een huisgenoot die nog niet heeft geantwoord krijgt bij het openen van de app (telefoon) een **pop-up** met de poll en de drie keuzes. De pop-up verdwijnt zodra hij antwoordt. Bij meerdere open polls komen ze na elkaar. De poll staat ook in *Openstaande acties* op Vandaag.
- [ ] **D5** Iedereen ziet live wie Ja, Misschien, Nee of nog niets heeft geantwoord, en hoeveel mensen er meeeten (Ja).
- [ ] **D6** De poll staat op zijn datum in de agenda. Maker en admin kunnen hem wijzigen of verwijderen; verwijderen ruimt ook de antwoorden op. Na de datum verdwijnt hij uit Vandaag en pop-ups.

### E. Woonkamer reserveren
- [ ] **E1** Via Agenda → + Toevoegen → *Woonkamer reserveren* vul je in: **datum**, **van** (tijd), **tot** (tijd) en een **omschrijving** met een hint ("Hoeveel mensen komen er en wat is er verder belangrijk?"). Alle velden verplicht, omschrijving maximaal 200 tekens.
- [ ] **E2** De eindtijd mag na middernacht liggen (bijvoorbeeld 20:00 tot 01:00) en een reservering duurt maximaal 24 uur. Een tijd in het verleden of een eindtijd gelijk aan of voor de begintijd (op dezelfde dag) wordt geweigerd. — *klaar als:* 20:00 tot 01:00 wordt geaccepteerd en 20:00 tot 20:00 niet.
- [ ] **E3** Overlapt de nieuwe reservering met een bestaande, dan **waarschuwt** de app ("Al gereserveerd door <naam> van <tijd> tot <tijd>") met de keuzes *Toch reserveren* en *Terug*. De reservering **mag** dus toch.
- [ ] **E4** Reserveringen staan voor iedereen in de agenda (Maand en Lijst), herkenbaar anders dan een huisactiviteit, met naam, tijd en omschrijving.
- [ ] **E5** Alleen maker en admin kunnen een reservering wijzigen of verwijderen. Er worden **geen meldingen** verstuurd bij reserveringen.

### F. Boodschappenlijst
- [ ] **F1** Op een scherm Boodschappen (bereikbaar volgens B7) voeg je een **product** toe (verplicht, maximaal 60 tekens) met optioneel een **aantal stuks** (1 tot 99).
- [ ] **F2** Iedereen ziet de lijst met per product wie het toevoegde, en iedereen kan toevoegen en afvinken ("gekocht"). Een afgevinkt product blijft **24 uur** grijs en doorgestreept zichtbaar met de naam van wie hem afvinkte, en is daarna uit de lijst verdwenen. Binnen die 24 uur kun je het afvinken ongedaan maken.
- [ ] **F3** De maker van een product kan het aantal en de naam wijzigen en het verwijderen; de admin kan elk product verwijderen.
- [ ] **F4** Een leeg productveld wordt geweigerd. Er worden geen meldingen verstuurd voor de boodschappenlijst.
- [ ] **F5** De Vandaag-kaart toont het aantal open items en een snel toevoegveld.

### H. Meldingen
- [ ] **H5** De nieuwe soorten meldingen (verjaardag en nieuwe eetpoll) gebruiken hetzelfde meldingenpad, dezelfde dedup en dezelfde pauzefunctie als de bestaande.

### Z. Algemeen
- [ ] **Z1** Alle bestaande functies blijven werken zoals nu (ook alles uit ronde 03). `npm test` groen, nieuwe tests voor de nieuwe logica (verjaardagen incl. 29 februari, eetpoll, reserveringsoverlap en -tijden, boodschappen incl. 24-uursregel).
- [ ] **Z2** Eén nieuwe migratie `supabase/migration_r04.sql`: additief en idempotent, alleen `sd_`, RLS aan op elke nieuwe tabel, schrijven via `SECURITY DEFINER`-functies met `search_path`, en de uitvoerrechten ook expliciet intrekken voor `anon`/`authenticated` waar dat moet (Supabase geeft die standaard). Rechten per rol getest (maker, andere huisgenoot, admin, niet ingelogd, iPad). Alleen Claude Code voert hem uit.
- [ ] **Z3** Elk gewijzigd of nieuw scherm is gecontroleerd op 390x844, 1024x768 en 1194x834, in donker en licht thema, zonder horizontale scroll en met 0 console-fouten. Screenshots in `docs/screenshots/r04/`, **van elk nieuw scherm in elk formaat en thema**. Contrast: tekst minimaal 4,5:1. Commit de lokale mock-server waarmee je test (bijvoorbeeld in `tests/mock/`), zodat Claude Code dezelfde schermen ingelogd kan naklikken.
- [ ] **Z4** Tijdens bouwen en testen gaan **geen echte meldingen of mails naar huisgenoten** (meldinglogica alleen met `dry_run` en gesimuleerde datums).
- [ ] **Z5** `README.md` en `AGENTS.md` zijn bijgewerkt.

## Bijzondere situaties
- Nieuwe huisgenoot of eerste keer inloggen na deze update: verjaardagspop-up verschijnt; bij meerdere pop-ups (verjaardag en eetpoll) één voor één, verjaardag eerst.
- Geen internet: bestaande turf-wachtrij werkt als nu. Nieuwe functies hoeven offline niet te werken maar geven een duidelijke melding.
- Inactieve huisgenoten krijgen geen meldingen en tellen niet mee in polls en het bord.
- iPad: geen pop-ups voor verjaardag of eetpoll (gedeeld toestel). Wel aanmaken van poll, reservering en boodschap via "Wie ben je?" (B14 en B15).
- Twee mensen voegen tegelijk hetzelfde product of dezelfde reservering toe: beide worden opgeslagen, bij overlap geldt E3.

## Stijl
- Zelfde sfeer, kleuren en thema's als nu; geen nieuwe huisstijl. Rustig en overzichtelijk: kaarten met korte teksten, labels van 1 tot 2 Nederlandse woorden.
- Gebruik een frontend-design-skill als die beschikbaar is.

## Niet doen (buiten deze ronde)
- Niet de meldingenlijst, agenda-schakelaars of de meldingentests bouwen (G1–G3, H1–H4): die horen bij ronde 05.
- Geen zesde hoofdtab, geen hamburgermenu, geen tegelscherm.
- Geen Vandaag, geen pop-ups en geen eigen tabs op de huis-iPad. Op de iPad geen antwoorden op polls, geen afvinken van boodschappen en geen wijzigen of verwijderen van reserveringen; dat kan op de telefoon.
- Geen kosten of prijzen bij boodschappen, geen herinneringen voor eetpolls, geen meldingen bij woonkamerreserveringen of boodschappen.
- Geen aanpassing van de toegang van Lars tot de Google Sheet (hij kan nu alleen lezen; later een Excel-bestand). Geen wijziging van de tijd van de dinsdag-herinnering zonder akkoord.
- Geen functies toevoegen die hier niet staan; ideeën onder "Suggesties" in het rapport.

## Randvoorwaarden
- **Data:** Supabase, project gedeeld met de studiewebsite, alleen prefix `sd_`, RLS aan, bestaande tabellen niet wijzigen of verwijderen. Alleen additief: nieuwe `sd_`-tabellen, of een kolom toevoegen aan een bestaande `sd_`-tabel met `ADD COLUMN IF NOT EXISTS` (bijvoorbeeld voor de verjaardag).
- **Techniek:** bestaande stack blijft (statische HTML/CSS/JS in `public/`, serverfuncties in `api/`, geen build-stap). De rest legt Neon vast in `docs/r04-3-plan.md`.

## Wat Josse (misschien) zelf moet doen
- Niets vooraf.
