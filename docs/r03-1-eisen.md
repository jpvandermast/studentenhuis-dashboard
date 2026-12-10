# Eisen ronde 03: nieuwe navigatie, anytimer-fix en nieuwe functies

*App: studentenhuis-dashboard (Huize Simba) · Datum: 10 december 2026 · Opgesteld met Josse in Claude chat*

## Afspraken voor deze ronde
- **Soort:** aanpassing (bestaande app, live op de telefoons van de huisgenoten)
- **Uitvoering:** in rondes
- **Fasering:** Neon bepaalt de fases in `docs/r03-3-plan.md` en bouwt in deze ronde alleen fase 1. Claude Code zet de resterende eisen daarna in `r04-…`.
- **Live zetten:** direct mergen (Claude Code merget naar `main` als alle controles goed zijn)
- **Branch:** `r03-navigatie-en-functies`
- **Basis voor de indeling:** `docs/r03-0-onderzoek-ui.md`. De ontwerpregels in hoofdstuk 6 daarvan (max. 5 hoofdtabs, max. 3 segmenten, geen hamburgermenu, max. 2 navigatielagen, turven in 1 tik, iPad blijft persoonloos) zijn bindend voor deze ronde.

## Doel
De app krijgt een overzichtelijke nieuwe indeling met een Vandaag-startscherm en vijf nieuwe of verbeterde onderdelen: een gerepareerd anytimer-bord, verjaardagen, samen eten (poll), woonkamer reserveren en een boodschappenlijst. Daarnaast krijgen meldingen een vangnet in de app en kan iedereen kiezen welke onderdelen in de eigen agenda komen. Zonder dat een bestaande functie verdwijnt of de app een wirwar wordt.

## Gebruikers en apparaten
- 11 huisgenoten, bijna allemaal op de **telefoon** (390x844, PWA, donker en licht thema).
- Gedeelde **huis-iPad** (1024x768 en 1194x834, altijd aan, geen persoonlijke login, patroon "Wie ben je?").
- **MacBook** alleen voor de beheerder (admin).

## Eisen (checklist)

### A. Anytimer-bord omdraaien en leesbaar maken
*Aanleiding:* op het bord (iPad en MacBook) staat nu de **rij = houder** en **kolom = op wie**. Op het echte whiteboard van het huis is dat andersom: **kolom (horizontaal) = wie de anytimer heeft**, **rij (verticaal) = op wie die gebruikt mag worden**. Daardoor is alles gespiegeld ingevoerd en staat bij Josse "8 anytimers op hem" terwijl hij er 8 heeft op anderen en er maar 1 op hem is.
- [ ] **A1** Op de iPad en op de MacBook (admin): kolommen = houder (wie heeft de anytimer), rijen = op wie. De hoeklabel en uitleg zeggen dat duidelijk. — *klaar als:* in de kolom van Josse en de rij van Annabel staat een 1 als Josse een anytimer op Annabel heeft.
- [ ] **A2** De namen in de kopregel (kolommen) staan **volledig uitgeschreven**, niet afgekapt tot 4 letters. — *klaar als:* "Annabel", "Melchior", "Bastiaan", "Laurens" staan helemaal in beeld.
- [ ] **A3** Het bord past nog steeds op de iPad (1024x768 en 1194x834) met 11 huisgenoten zonder horizontaal scrollen, en de tikvlakken blijven groot genoeg om met een duim te bedienen. — *klaar als:* geen horizontale scroll en elke + en − is goed te raken.
- [ ] **A4** De 25 bestaande anytimers (status "beschikbaar", allemaal door Josse als admin ingevoerd) en het correctielog worden **eenmalig omgewisseld** (houder en "op wie" verwisselen). Daardoor staat elk getal na de wijziging op **dezelfde plek op het scherm** als nu, maar betekent het nu het goede. — *klaar als:* een screenshot van het bord vóór en na de wijziging laat dezelfde getallen op dezelfde plekken zien, en het totaal aantal anytimers is gelijk.
- [ ] **A5** De omwisseling gebeurt **maar één keer**: wordt de migratie per ongeluk nog eens gedraaid, dan wisselt de stand niet nog eens terug. — *klaar als:* tweemaal draaien op een testkopie geeft hetzelfde resultaat als eenmaal.
- [ ] **A6** "Op mij" en "Van mij" (telefoon en iPad) kloppen met het bord. — *klaar als:* voor Josse staat bij "Van mij" een totaal van 8 (bij Annabel 1, Bastiaan 1, Jesse 4, Aimee 1, Lars 1) en bij "Op mij" 1 (van Annabel).
- [ ] **A7** Met + en − op het adminbord pas je het aantal aan voor de juiste combinatie (kolom = houder, rij = op wie). Het correctielog toont een duidelijke zin ("X heeft nu N anytimers op Y"). — *klaar als:* een aanpassing in een cel verschijnt direct in "Op mij" van de juiste persoon en "Van mij" van de juiste houder.
- [ ] **A8** Bestaande tests die de oude richting vastleggen worden aangepast op de nieuwe richting. Leg in het rapport per aangepaste test uit waarom. Er worden geen tests verwijderd.

### B. Nieuwe indeling van de app
Volgens `docs/r03-0-onderzoek-ui.md` (optie A voor de telefoon).
**Telefoon**
- [ ] **B1** De onderbalk heeft **5 tabs** in deze volgorde: **Vandaag**, **Turven**, **Taken**, **Agenda**, **Meer**. Elke tab heeft een icoon en één woord. De actieve tab is duidelijk herkenbaar (ook voor schermlezers). De app opent op **Vandaag**.
- [ ] **B2** **Vandaag** is een rustig, actiegericht startscherm met compacte kaarten: *Openstaande acties* (alleen zichtbaar als er iets openstaat: RSVP-vragen, ruilverzoeken, datumprikkers die bijna sluiten, open eetpolls), *Snel turven* (jouw maandstand en een knop voor +1 van het standaardproduct in **1 tik**, met een link naar Turven voor een ander product of een huisactiviteit), *Jouw taak deze week* (met link naar Taken), *Eerstvolgende in de agenda* (met jouw RSVP-status) en *Boodschappen* (aantal open items, veld om snel iets toe te voegen, link "Alles bekijken"). — *klaar als:* op 390x844 zie je zonder scrollen minimaal de openstaande acties en de turfknop.
- [ ] **B3** **Taken** vervangt de tabs Mijn taak en Rooster, met een segmentbalk van precies 3: **Mijn taak | Rooster | Ruilen**. Alle taakbeschrijvingen blijven bereikbaar via een knop in Rooster en via een tik op een taaknaam. — *klaar als:* alles wat je nu bij Mijn taak en Rooster kunt doen, kan nog, en je vindt het in één blik.
- [ ] **B4** **Turven** behoudt de segmentbalk **Turven | Bak-tijden | Anytimers** (3). Het Jaaroverzicht blijft een knop. De namen en iconen van Turven en Agenda blijven gelijk aan nu.
- [ ] **B5** **Agenda** behoudt **Maand | Lijst | Datumprikker** (3). Bovenaan staat één knop **+ Toevoegen** met de keuze: *Activiteit*, *Woonkamer reserveren*, *Samen eten*.
- [ ] **B6** **Meer** vervangt Instellingen. De kop is "Instellingen & meer". Groepen met korte rijen: *Jouw app* (pushmeldingen, agenda op je telefoon, thema, apparaatkeuze), *Account*, *Overzichten* (Jaaroverzicht, Alle taakbeschrijvingen, Boodschappenlijst, Mijn verjaardag) en onderaan *Beheer* (admin-login).
- [ ] **B7** Het is overal mogelijk de Boodschappenlijst te openen: vanaf de Vandaag-kaart en vanuit Meer. Er komt geen zesde hoofdtab.
- [ ] **B8** Geen bestaande functie verdwijnt. In het rapport staat een tabel "functie → nieuwe plek" met **alle** functies uit hoofdstuk 2 van het onderzoek. — *klaar als:* Claude Code kan elke regel van die tabel nalopen in de app.
- [ ] **B9** Tab- en segmentknoppen zijn minimaal **44 px** hoog op de telefoon. Er zijn geen geneste subtabs: maximaal onderbalk → segmentbalk, details openen in een pop-up of een scherm met terugknop.

**Huis-iPad**
- [ ] **B10** De iPad behoudt de bovenbalk **Turven | Huistaken | Agenda** met **Instellingen** als compact tandwiel rechts. Geen Vandaag-scherm en geen persoonlijke pop-ups. Start en keert altijd terug op Turven. De bovenbalk- en segmentknoppen zijn minimaal **48 px** hoog (nu 40 px).
- [ ] **B11** De iPad toont in de Agenda ook verjaardagen, samen-eten-polls en woonkamerreserveringen. Verjaardagen en polls zijn daar **alleen lezen** (antwoorden op een poll kan op de telefoon).
- [ ] **B14** Op de iPad kun je **aanmaken** zonder eigen tab: in de Agenda staat een knop **+ Toevoegen** met *Activiteit*, *Woonkamer reserveren* en *Samen eten*, elk via het bestaande "Wie ben je?" (met de 60-seconden-reset) en met dezelfde velden en regels als op de telefoon (D1 en E1 tot en met E3). — *klaar als:* op de iPad kies je je naam, maak je een woonkamerreservering en een poll, en ze staan direct in de agenda met jouw naam als maker.
- [ ] **B15** Op de iPad voeg je **boodschappen toe** zonder eigen tab: een knop **Boodschappen** op het Turven-startscherm (bijvoorbeeld in de linker zijbalk bij "Turven voor huisactiviteit") opent een venster met de lijst en een toevoegveld (product en optioneel aantal), via "Wie ben je?". Op de iPad is de lijst alleen te bekijken en aan te vullen; afvinken kan op de telefoon. — *klaar als:* een product dat je op de iPad toevoegt staat direct op de telefoons, met jouw naam erbij.
- [ ] **B16** De iPad-acties in B14 en B15 gebruiken het bestaande iPad-patroon: de gekozen huisgenoot is de maker, een inactieve huisgenoot wordt geweigerd, en de serverkant controleert dat. Er komen geen nieuwe tabs of persoonlijke schermen op de iPad.

**MacBook (admin)**
- [ ] **B12** De zijbalk wordt gegroepeerd in 4 groepen met kleine kopjes (*Algemeen*, *Turven & huis*, *Rooster & agenda*, *Systeem*) volgens hoofdstuk 5.3 van het onderzoek. Alle bestaande onderdelen blijven behouden en de actieve is duidelijk gemarkeerd.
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

### G. Meldingenlijst en agenda-koppeling
- [ ] **G1** Een belletje (op Vandaag of in de bovenbalk) opent een **meldingenlijst** met de laatste 30 meldingen die voor jou bedoeld waren (huistaak, verjaardag, nieuwe eetpoll en de bestaande soorten), met een indicator voor ongelezen. Een tik opent het bijbehorende onderdeel. — *klaar als:* een melding die je telefoon miste (app dicht, geen internet) staat bij het volgende openen alsnog in de lijst.
- [ ] **G2** Onder Meer → "Agenda op je telefoon" kies je met aan/uit-schakelaars welke onderdelen in je eigen agenda komen, logisch ingedeeld: **Huis** (Huisactiviteiten, Samen eten en woonkamer, Verjaardagen) en **Persoonlijk** (Mijn huistaak).
- [ ] **G3** De bestaande agenda-link blijft werken. Wat er nu al in zit (huisactiviteiten en je eigen taak) blijft aan; de nieuwe onderdelen staan **uit** tot je ze aanzet. Een wijziging werkt direct in de link zonder een nieuwe link te hoeven toevoegen (agenda-apps verversen zelf met vertraging; noem dat in de uitleg onder de schakelaars). — *klaar als:* uitzetten van "Mijn huistaak" haalt de taak uit de link-uitvoer; aanzetten van "Verjaardagen" voegt ze toe.

### H. Controleren en testen van meldingen (voor Claude Code, geen echte meldingen naar huisgenoten)
- [ ] **H1** Test met `dry_run` en gesimuleerde datums dat de bestaande huistaakmeldingen werken: maandag 09:00 krijgt iedereen met een taak (niet vrij) "Huistaak vandaag"; dinsdag 12:00 krijgt alleen wie nog **niet** is afgevinkt, vrijgesteld of vervangen een herinnering; vrijdag alleen de vuilnispersoon; een tweede run geeft geen dubbele meldingen. Josse verwacht een herinnering voor wie op maandag nog niets heeft afgevinkt: nu staat die op dinsdag 12:00. Meld in de review wat er precies gebeurt en pas de tijd **niet** aan zonder akkoord van Josse.
- [ ] **H2** Controleer dat de planning echt draait: de GitHub-workflow `huistaken-meldingen.yml` is actief, `CRON_SECRET` staat als GitHub Secret, de laatste runs zijn geslaagd. (De planning staat niet in `vercel.json`; dat is bewust.)
- [ ] **H3** Stuur één echte testmelding alleen naar Josse zelf via het bestaande test-pad.
- [ ] **H4** **Offline:** onderzoek hoe de pushlevering werkt als een toestel geen internet heeft (nu wordt geen bewaartijd ingesteld). Zet een zinnige bewaartijd per soort melding en leg in het rapport in gewone taal uit wat er gebeurt op iPhone en Android. Beloof niets wat niet getest of onderbouwd is.
- [ ] **H5** De nieuwe soorten meldingen (verjaardag en nieuwe eetpoll) gebruiken hetzelfde meldingenpad, dezelfde dedup en dezelfde pauzefunctie als de bestaande.

### Z. Algemeen
- [ ] **Z1** Alle bestaande functies blijven werken zoals nu. `npm test` groen, nieuwe tests voor de nieuwe logica.
- [ ] **Z2** Eén nieuwe migratie `supabase/migration_r03.sql`: additief en idempotent, alleen `sd_`, RLS aan op elke nieuwe tabel, schrijven via `SECURITY DEFINER`-functies met `search_path`, rechten per rol getest (maker, andere huisgenoot, admin, niet ingelogd, iPad). Alleen Claude Code voert hem uit.
- [ ] **Z3** Elk gewijzigd of nieuw scherm is gecontroleerd op 390x844, 1024x768 en 1194x834, in donker en licht thema, zonder horizontale scroll en met 0 console-fouten. Screenshots in `docs/screenshots/r03/`. Contrast: tekst minimaal 4,5:1.
- [ ] **Z4** Tijdens bouwen en testen gaan **geen echte meldingen of mails naar huisgenoten**.
- [ ] **Z5** `README.md` en `AGENTS.md` zijn bijgewerkt (nieuwe indeling, nieuwe functies, de regel over meldingen: ze staan nu aan, testen alleen met `dry_run`).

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
- Geen zesde hoofdtab, geen hamburgermenu, geen tegelscherm.
- Geen Vandaag, geen pop-ups en geen eigen tabs op de huis-iPad. Op de iPad geen antwoorden op polls, geen afvinken van boodschappen en geen wijzigen of verwijderen van reserveringen; dat kan op de telefoon.
- Geen kosten of prijzen bij boodschappen, geen herinneringen voor eetpolls, geen meldingen bij woonkamerreserveringen of boodschappen.
- Geen aanpassing van de toegang van Lars tot de Google Sheet (hij kan nu alleen lezen; later een Excel-bestand). Geen wijziging van de tijd van de dinsdag-herinnering zonder akkoord.
- Geen functies toevoegen die hier niet staan; ideeën onder "Suggesties" in het rapport.

## Randvoorwaarden
- **Data:** Supabase, project gedeeld met de studiewebsite, alleen prefix `sd_`, RLS aan, bestaande tabellen niet wijzigen of verwijderen (behalve de eenmalige omwisseling in A4 van `sd_anytimers` en `sd_anytimer_correcties`, die Claude Code uitvoert).
- **Techniek:** bestaande stack blijft (statische HTML/CSS/JS in `public/`, serverfuncties in `api/`, geen build-stap). De rest legt Neon vast in `docs/r03-3-plan.md`.

## Wat Josse (misschien) zelf moet doen
- Niets vooraf. Na het mergen kan hij op zijn iPhone controleren of de pop-ups en het nieuwe Vandaag-scherm goed aanvoelen.
