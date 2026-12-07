# Eisen ronde 02: fixes, agenda voor iedereen, voorraad aan/uit, Anytimers en Bak-tijden (telefoon, iPad en admin)

*App: studentenhuis-dashboard (Huize Simba) · Datum: 7 december 2026 · Opgesteld met Josse in Claude chat*

## Afspraken voor deze ronde
- **Soort:** aanpassing (de app staat al op de telefoons van alle huisgenoten)
- **Uitvoering:** **in één keer.** Antigravity bouwt alles in deze ene ronde (onderdelen 1 t/m 8 in `r02-2-opdracht-antigravity.md`, in volgorde, elk afgerond voordat het volgende begint). Claude Code controleert alles in één controleronde.
- **Fase-indeling:** geen aparte rondes; dit is r02.
- **Live zetten:** **eerst preview.** Claude Code controleert, voert de migratie uit en stopt daarna. Josse test op de Vercel-preview en geeft zelf akkoord; pas daarna merget Claude Code naar `main`.
- **Branch:** `r02-uitbreiding`

## Doel
Een aantal ergernissen uit de eerste dagen live gebruik oplossen, de app eenvoudiger maken (voorraad kan uit, iedereen kan zelf een activiteit aan de agenda toevoegen) en twee nieuwe onderdelen toevoegen die het huis nu op papier en op een whiteboard doet: **Anytimers** en **Bak-tijden**. Alles moet werken op de telefoon, op de huis-iPad en (voor beheer) op de MacBook.

**Anytimer:** een recht dat één huisgenoot (de houder) heeft **op één andere** huisgenoot: de houder mag op elk moment aangeven dat die ander een biertje moet drinken. Het geldt per paar (houder → ander), niet voor iedereen. **Bak-tijd:** de tijd waarin iemand een biertje opdrinkt, per soort (rietbak, glas, ice fles, wijnfles).

## Gebruikers en apparaten
- **Telefoon:** alle 11 huisgenoten op de iPhone (390×844 en 430×932, als app op het beginscherm én in Safari). Ingelogd op eigen naam.
- **Huis-iPad:** staat in de gang, **niemand is ingelogd**; je tikt gewoon op je naam (zoals bij turven nu). Liggend (1194×834 en 1024×768) en staand (834×1194). Admin kan er 10 minuten inloggen (bestaand gedrag).
- **MacBook (admin, Josse):** beheer.
- Josse test op de Vercel-preview met zijn eigen account.

## Eisen (checklist)

### A. Schermranden op de iPhone
- [ ] **A1** De bovenkant van elke mobiele pagina begint **onder** de Dynamic Island/notch en de statusbalk (tijd, wifi, batterij). — *klaar als:* op 390×844 en 430×932 (met `env(safe-area-inset-top)` of gelijkwaardig) de kop van elke pagina (Mijn taak, Rooster, Agenda, Turven, Instellingen) volledig leesbaar is en niets achter de statusbalk verdwijnt, in de geïnstalleerde app én in Safari.
- [ ] **A2** Onder de onderbalk zit **geen lege balk** meer. — *klaar als:* de onderbalk (Mijn taak, Rooster, Agenda, Turven, Instellingen) tegen de onderrand van het scherm aansluit; de veilige ruimte onder de balk (home-indicator) zit **binnen** de balk, niet als aparte lege strook eronder; de laatste regel van elke pagina wordt niet afgedekt door de balk.
- [ ] **A3** Door A1 en A2 verandert er niets aan de iPad-weergave en de MacBook-admin (screenshots vóór en na gelijk).

### B. Icoon
- [ ] **B1** Het icoon bij de tab Turven is een **biertje** (glas of pul met schuim) in plaats van het theekopje, op **mobiel (onderbalk) én op de iPad (zijbalk)** en overal waar dezelfde knop/icoon staat. — *klaar als:* het nieuwe icoon in dezelfde stijl en grootte (lijnicoon, zelfde lijndikte) staat en er nergens meer een theekopje voor Turven wordt gebruikt.

### C. Wisselen tussen producten
- [ ] **C1** Wisselen tussen producten (bijvoorbeeld Bier ↔ Apple Bandit) werkt direct, op mobiel én op de iPad. — *klaar als:* na een tik op een ander product binnen ongeveer 0,3 seconde zichtbaar is welk product geselecteerd is, en de knop "+1 …turven" en de tekst "Tik op een naam om +1 … te turven" het nieuwe product noemen.
- [ ] **C2** De oorzaak van de vertraging/het niet werken is gevonden en uitgelegd in het rapport (in gewone taal), met een meting vóór en na. — *Aanwijzing:* `selectProduct()` in `public/js/app.js` ververst vermoedelijk alleen de productbalk en de herstelbalk, niet de mobiele turfpagina; ook een volledige hertekening of een netwerkaanroep bij het wisselen kan traag zijn. Controleer dit, neem niets aan.
- [ ] **C3** Het wisselen werkt ook met meer producten. — *klaar als:* getest met 2, 3 en 5 actieve producten; een nieuw product dat de admin toevoegt verschijnt zonder dat de app opnieuw geïnstalleerd hoeft te worden en kan meteen geselecteerd en geturfd worden.
- [ ] **C4** Het automatisch terugspringen naar het standaardproduct na 12 seconden blijft werken zoals nu.
- [ ] **C5** Er is een automatische test voor de keuzelogica (selecteren, terugspringen, nieuw product) die groen is.

### D. Voorraad aan of uit (admin)
- [ ] **D1** In de admin staat in het tabblad **Producten**, bovenaan, een schakelaar **"Voorraad bijhouden"** met korte uitleg. — *klaar als:* de schakelaar werkt, onthoudt zijn stand in de database en geldt voor alle apparaten.
- [ ] **D2** **Standaard staat voorraad uit** (ook direct na de migratie).
- [ ] **D3** Als voorraad **uit** staat, is op mobiel, iPad en MacBook nergens voorraad te zien: geen voorraadgetallen, geen lage/lege-voorraad-banner, geen voorraadpagina of -onderdeel, geen pushmelding, mail of pop-up over voorraad. — *klaar als:* alle schermen en functies met `voorraad` in de code (o.a. `voorraad.js`, `app.js`, `admin.js`, `macbook.js`, cron) op de uit-stand getest zijn.
- [ ] **D4** Als voorraad uit staat, kan turven nooit worden geweigerd omdat het product "op" is, en turven (ook voor een huisactiviteit en ongedaan maken) verandert de voorraad **niet**. De voorraadgetallen in de database blijven onaangeraakt.
- [ ] **D5** Als de admin voorraad weer **aanzet**, werkt alles precies zoals vóór deze ronde. De admin krijgt dan een melding dat de voorraad sinds het uitzetten niet is bijgehouden en eventueel gecorrigeerd moet worden.
- [ ] **D6** Er wordt **niets verwijderd** aan voorraadcode, tabellen of gegevens: alleen verborgen en uitgeschakeld.
- [ ] **D7** De 17+ bestaande tests blijven groen; er komen tests bij voor de uit-stand (geen voorraadaftrek, geen weigering) en de aan-stand (zoals nu).

### E. Iedereen kan een activiteit aan de agenda toevoegen
- [ ] **E1** In de tab Agenda op **mobiel** staat voor elke ingelogde huisgenoot een knop **"Activiteit toevoegen"** (naast de bestaande datumprikker). — *klaar als:* een gewone huisgenoot (niet-admin) zonder de MacBook een activiteit kan aanmaken.
- [ ] **E2** Het formulier heeft dezelfde velden als het bestaande admin-formulier voor een huisactiviteit (zie `admin.js`, "Nieuwe huisactiviteit toevoegen"), inclusief **"Voor wie"** (iedereen of een selectie huisgenoten). Titel en datum zijn verplicht; titel maximaal 80 tekens.
- [ ] **E3** De maker wordt opgeslagen. **Alleen de maker en de admin** kunnen de activiteit wijzigen of verwijderen; voor anderen staan die knoppen er niet, en de server weigert het met de tekst "Alleen de maker of de admin mag dit." — *klaar als:* getest met een tweede huisgenoot en met niet-ingelogd.
- [ ] **E4** **Alleen de uitgenodigden** (zonder de maker zelf) krijgen een melding via dezelfde route als bij activiteiten van de admin (pushmelding → anders mail → anders alleen pop-up in de app). Geen melding naar niet-uitgenodigden.
- [ ] **E5** Aanwezigheid, turven voor huisactiviteit, kostenverdeling en de ICS-agendalink werken voor activiteiten van huisgenoten precies zoals voor activiteiten van de admin.
- [ ] **E6** De bestaande datumprikker en het admin-formulier blijven werken zoals nu.
- [ ] **E7** **iPad:** zie L6.
- [ ] **E8** Tests voor de rechten (maker, andere huisgenoot, admin) zijn groen.

### F. Huisgenoten in de admin
- [ ] **F1** Het formulier **"Nieuwe huisgenoot toevoegen"** heeft een veld **E-mailadres (optioneel)**. — *klaar als:* het adres bij toevoegen wordt opgeslagen op dezelfde plek als bij de bestaande knop "Opslaan" bij een huisgenoot (`adminSetHuisgenootEmail`), een ongeldig adres wordt geweigerd met een duidelijke tekst, en leeg laten mag. Het aanmaken van het account blijft de aparte knop **"Account aanmaken"**.

### G. Fiscus is nu Lars
- [ ] **G1** In de admin (tabblad Maandafsluiting) staat geen "Sophie" meer als fiscus. De uitleg gaat over "de fiscus-mail naar de fiscus (Lars)". — *klaar als:* `grep -i sophie` in `public/` en `api/` alleen nog de vaste ruil Aimee ↔ Sophie in het rooster oplevert.
- [ ] **G2** In `.env.example` staat bij `MAIL_TO` **geen** echt e-mailadres meer (alleen `MAIL_TO=`).

### H. De tab Turven krijgt drie keuzes
- [ ] **H1** Op **mobiel** toont de tab Turven bovenaan een compacte keuzebalk met **Turven**, **Bak-tijden** en **Anytimers**. De onderbalk blijft op 5 tabs. — *klaar als:* een tik de bijbehorende inhoud toont zonder de pagina te herladen.
- [ ] **H2** Standaard staat **Turven** geselecteerd en de bestaande turfpagina werkt precies zoals nu (inclusief productwissel en "Turven voor huisactiviteit"). De laatst gekozen keuze wordt op het apparaat onthouden (met `try/catch` rond opslag; bij falen standaard Turven).
- [ ] **H3** **iPad:** dezelfde drie keuzes bovenaan de pagina Turven; de iPad-zijbalk blijft op 4 pagina's (Turven, Huistaken, Agenda, Instellingen). Zie L1.

### I. Anytimers (telefoon)
- [ ] **I1** **Overzicht "Mijn anytimers":** een lijst per huisgenoot waarop ik anytimers heb, met het aantal beschikbare anytimers. Wie op 0 staat, staat niet in de lijst. — *klaar als:* Josse met 2 anytimers op Lars "Lars · 2" ziet.
- [ ] **I2** **Anytimer erbij:** ik kies een andere huisgenoot en tik "Anytimer erbij"; het aantal gaat met 1 omhoog. Ik kan optioneel een korte reden invullen (maximaal 60 tekens, bijv. "gewonnen met pokeren"). Ik kan dit alleen voor **mezelf** als houder doen (dus alleen anytimers die ik zelf heb) en nooit op mezelf.
- [ ] **I3** **Verkeerd ingevoerd:** de houder kan een **beschikbare** anytimer verwijderen, met een bevestiging. De admin kan dat voor iedereen.
- [ ] **I4** **Inzetten:** in mijn lijst tik ik bij een persoon op "Inzetten". Eén beschikbare anytimer gaat naar **"Ingezet"** (het aantal beschikbaar daalt met 1) en staat in een aparte lijst "Ingezet, nog af te ronden" met de naam van de ander en het tijdstip.
- [ ] **I5** **Afgerond:** bij een ingezette anytimer tik ik "Afgerond"; de anytimer verdwijnt uit de lijst en telt niet meer mee. Ik kan een ingezette anytimer ook **annuleren**; hij komt dan terug bij beschikbaar.
- [ ] **I6** Alleen de houder (en de admin) kan toevoegen, verwijderen, inzetten, annuleren en afronden. De server weigert anderen met een duidelijke tekst.
- [ ] **I7** **Geen enkele melding** (push, mail of pop-up) naar de ander, bij toevoegen, inzetten, annuleren of afronden.
- [ ] **I8** Afgeronde anytimers blijven in de database staan (status "afgerond", met tijdstip); er is hiervoor geen scherm nodig.
- [ ] **I9** In de keuzelijst staan alleen **actieve** huisgenoten; bestaande anytimers van of op een daarna inactief gemaakte huisgenoot blijven bestaan.
- [ ] **I10** Zonder wifi toont de app een duidelijke fout en voert niets half uit.

### J. Bak-tijden (telefoon)
- [ ] **J1** De database bevat bij de migratie vier **soorten**: **Rietbak**, **Glas**, **Ice fles** en **Wijnfles**. Elke soort heeft een invoertype: *seconden* (Rietbak, Glas, Wijnfles) of *minuten + seconden* (Ice fles).
- [ ] **J2** Op het scherm Bak-tijden kies ik een soort, kies ik **wie** de tijd heeft gezet (standaard ikzelf, maar elke andere huisgenoot kan ook) en vul ik de tijd in. Bij *seconden* is er één veld in seconden met **één decimaal** (bijv. 3,4). Bij *minuten + seconden* zijn er twee velden, minuten (0 is toegestaan) en seconden met één decimaal (bijv. 0 min 48,2 sec).
- [ ] **J3** Validatie: de tijd moet groter dan 0 zijn en onder de 60 minuten blijven; seconden bij *minuten + seconden* zijn tussen 0 en 59,9; ongeldige invoer geeft een duidelijke melding en slaat niets op. De tijd wordt opgeslagen als geheel aantal **tienden van seconden**.
- [ ] **J4** Elke tijd onthoudt ook **wie hem heeft ingevoerd** (kan een ander zijn dan degene die dronk; op de iPad "iPad") en het tijdstip.
- [ ] **J5** Weergave van tijden: *seconden* als `3,4 s`, *minuten + seconden* als `0:48,2` (m:ss,t). Nederlandse komma.
- [ ] **J6** **Verwijderen:** de persoon die de tijd heeft ingevoerd en de admin kunnen een tijd verwijderen (met bevestiging). Verwijderen is "zacht" (de rij blijft staan met een verwijderd-tijdstip) en podium en records worden daarna opnieuw bepaald.
- [ ] **J7** Een lijst "Mijn tijden" toont per soort mijn **beste** tijd en mijn laatste tijden (laatste 10), nieuwste bovenaan.
- [ ] **J8** Zonder wifi een duidelijke fout; niets half opgeslagen.
- [ ] **J9** Geen melding (push, mail of pop-up) bij het invoeren van een tijd of een record.

### K. Podium en records (telefoon en iPad)
- [ ] **K1** **Podium** per soort: de **top 3 snelste tijden aller tijden**, waarbij elke persoon maximaal **één plek** heeft (zijn eigen beste tijd). Bij gelijke tijd staat degene die de tijd het eerst heeft gezet hoger. Het podium is visueel herkenbaar (nummer 1 in het midden en het hoogst, 2 links, 3 rechts), met naam en tijd, in de bestaande stijl. Geen emoji; goud, zilver en brons mogen als kleurtint.
- [ ] **K2** Een soort zonder tijden toont "Nog geen tijden" in plaats van een leeg podium. Met 1 of 2 tijden toont het podium alleen die plekken. Alleen actieve huisgenoten tellen mee; tijden van een inactief gemaakte huisgenoot blijven bewaard.
- [ ] **K3** **Record-feed "Recent gebroken records":** elke keer dat een nieuwe tijd **strikt sneller** is dan het toenmalige record van die soort, komt er een regel met: wie, soort, nieuwe tijd, de vorige tijd en de vorige recordhouder, en de datum. De eerste tijd ooit in een soort staat als "Eerste record" zonder vorige tijd. Toon de laatste 20, nieuwste bovenaan.
- [ ] **K4** Als een tijd wordt **verwijderd** die een record was, wordt de feed zo bijgewerkt dat die regel weg is en het podium het juiste oude record laat zien.
- [ ] **K5** Er is **alleen** de feed in de app: geen pushmelding, geen mail, geen banner of confetti bij het invoeren.

### L. De huis-iPad (Anytimers, Bak-tijden, Agenda)
*Op de iPad is niemand ingelogd; je tikt op je naam, net als bij turven nu. Acties op de iPad worden vastgelegd met bron "ipad".*
- [ ] **L1** De pagina **Turven** op de iPad heeft bovenaan de keuzebalk **Turven | Bak-tijden | Anytimers**. De bestaande turfpagina blijft de standaard en is verder ongewijzigd (behalve B, C en D).
- [ ] **L2** **Wie ben je?** Waar een persoon gekozen moet worden (anytimers beheren, tijd invoeren, activiteit toevoegen) toont de iPad grote naam-tegels in dezelfde stijl als de turftegels (alle actieve huisgenoten, aanraakdoel minstens 56 px hoog). Geen wachtwoord.
- [ ] **L3** **Anytimers op de iPad:** twee delen. (1) Een **alleen-lezen overzicht van het hele huis**, als digitaal whiteboard: een tabel met houders als rijen en "op wie" als kolommen, met de aantallen beschikbare anytimers; leesbaar op de iPad liggend zonder scrollen. (2) **"Mijn anytimers":** na het tikken op je naam krijg je dezelfde acties als op de telefoon (erbij, inzetten, afronden, annuleren, verwijderen van een beschikbare). Na 60 seconden zonder aanraking, of na "Klaar", terug naar het overzicht.
- [ ] **L4** **Bak-tijden op de iPad:** de vier podia (één per soort) staan groot en leesbaar van een afstand naast of onder elkaar (2×2 liggend), met de record-feed ernaast of eronder. Een grote knop **"Tijd invoeren"** opent een formulier met: soort-tegels, naam-tegels (wie dronk), en een tijdinvoer met **grote cijfertoetsen** (geen klein toetsenbord) voor seconden en tienden (bij Ice fles ook minuten). Na opslaan terug naar het podium.
- [ ] **L5** **Ongedaan maken op de iPad:** direct na het opslaan van een tijd staat 60 seconden een balk "Laatste tijd: … · Ongedaan maken", zoals bij turven. Daarna kan alleen de admin (die 10 minuten kan inloggen) een tijd verwijderen.
- [ ] **L6** **Agenda op de iPad:** in de iPad-agenda een knop **"Activiteit toevoegen"**. Eerst "Wie ben je?" (de maker), daarna hetzelfde formulier als op mobiel (E2) met dezelfde meldingen (E4). Wijzigen of verwijderen van een activiteit op de iPad kan alleen door de admin; de maker doet dat op de eigen telefoon.
- [ ] **L7** **Server:** iPad-acties lopen via aparte functies (RPC) die zonder login werken en een huisgenoot-id meekrijgen, zelfde patroon als `sd_add_turf`. Ze controleren streng: alleen bestaande, actieve huisgenoten; geldige waarden; nooit een anytimer op jezelf; en ze markeren de actie altijd met bron "ipad". Telefoon-acties blijven aan de ingelogde huisgenoot gebonden en weigeren een ander id.
- [ ] **L8** Alle iPad-schermen zijn getest op 1194×834 en 1024×768 liggend en 834×1194 staand, zonder horizontaal scrollen, met knoppen en tegels die goed te raken zijn.

### M. Beheer (admin, MacBook)
- [ ] **M1** In de admin komt een tabblad **Anytimers** met een tabel: rijen = houder, kolommen = "op wie", cellen = aantal beschikbaar. Alle 11 huisgenoten staan erin; de diagonaal (zichzelf) is leeg/grijs.
- [ ] **M2** De admin kan elk aantal aanpassen (met + en − of door een getal in te voeren) voor elk paar. Dit is hoe Josse de **huidige stand van het whiteboard** zelf invoert; de app krijgt geen vooraf ingevulde stand. Een aanpassing is terug te vinden (wie, wanneer, van welk aantal naar welk aantal) en is binnen enkele seconden zichtbaar bij de houder.
- [ ] **M3** In de admin komt een tabblad **Bak-tijden** waar soorten staan met naam en invoertype. De admin kan een **nieuwe soort** toevoegen (naam en invoertype: seconden of minuten + seconden); die verschijnt binnen enkele seconden op alle apparaten met een leeg podium.
- [ ] **M4** De admin kan een soort **weghalen**, met een bevestiging die uitlegt dat de soort en het podium verdwijnen. De tijden worden niet echt uit de database verwijderd; de soort wordt verborgen en staat onder "Verborgen soorten" met een knop **Herstellen**.
- [ ] **M5** Twee soorten mogen niet dezelfde naam hebben (hoofdletterongevoelig). Naam maximaal 30 tekens. De admin kan de volgorde van de soorten wijzigen (omhoog/omlaag).
- [ ] **M6** De admin kan op de MacBook en (ingelogd) op de iPad elke tijd verwijderen.

### Z. Kwaliteit en veiligheid
- [ ] **Z1** De migratie (`supabase/migration_r02.sql`) is additief en idempotent, alleen `sd_`-objecten, RLS aan op elke nieuwe tabel, schrijven alleen via functies (RPC). **Achterwaarts compatibel:** de oude code op `main` (die nu op de telefoons staat) blijft na de migratie ongewijzigd werken. Dus geen verwijderde of hernoemde kolommen/functies, dezelfde functienamen, parameters en teruggegeven velden bij vervangen functies.
- [ ] **Z2** De bestaande tests blijven groen. Er komen tests bij voor: tijd inlezen en opmaken (tienden, m:ss,t, ongeldige invoer), podiumberekening (één plek per persoon, gelijke tijden, minder dan 3 tijden), recorddetectie (eerste record, sneller, gelijk is geen record, verwijderen van een record), de anytimer-regels (aantal, inzetten, afronden, annuleren, niet op jezelf), de productkeuze (C5) en de voorraad aan/uit (D7). Zet de logica in kleine losse bestanden die in Node te testen zijn, zoals `activiteit-kosten.js`.
- [ ] **Z3** Op 390×844 en 430×932 en op de iPad-formaten (L8) past elk nieuw scherm zonder horizontaal scrollen.
- [ ] **Z4** Tijdens testen geen echte meldingen of mails naar huisgenoten, en geen blijvende testgegevens in de echte database.

## Bijzondere situaties
- Voorraad uit en een product had al voorraad 0 of negatief → turven werkt gewoon, niets wordt getoond.
- Een huisgenoot voegt een activiteit toe terwijl de wifi weg is → duidelijke foutmelding, geen halve activiteit.
- Een huisgenoot zonder e-mailadres of zonder pushmelding wordt uitgenodigd → valt terug op pop-up in de app.
- Een huisgenoot zonder anytimers → "Je hebt nog geen anytimers" met de knop "Anytimer erbij".
- Twee mensen zetten tegelijk een tijd in dezelfde soort → beide worden opgeslagen; podium en feed blijven kloppen.
- Iemand zet een anytimer in terwijl de wifi wegvalt → duidelijke fout, de anytimer blijft beschikbaar.
- De admin verbergt een soort waarin iemand een record had → de feed toont die regels niet meer; bij Herstellen zijn ze er weer.
- Iemand kiest op de iPad per ongeluk de verkeerde naam → bij tijden is er 60 seconden ongedaan maken; bij anytimers kan de houder de ingevoerde of ingezette anytimer verwijderen of annuleren.

## Stijl
- Bestaande donkere stijl met oranje accent; geen nieuwe kleuren of lettertypen. De keuzebalk is een compacte segmentbalk (3 gelijke knoppen) die past op 390 px breed; op de iPad groter.
- Geen emoji, geen kleurverlopen die nu niet in de app staan. Gebruik een frontend-design-skill als die beschikbaar is.

## Niet doen (buiten deze ronde)
- Geen pushmeldingen of mails voor anytimers of bak-tijden.
- Geen persoonlijke-record-feed, geen maandklassement, geen overzicht "anytimers die anderen op mij hebben" op de telefoon (mag als suggestie in het rapport).
- De huidige stand van het whiteboard niet zelf invullen; Josse doet dat via de admin. De foto in `docs/bronnen/anytimers-whiteboard.jpg` is alleen ter referentie.
- Voorraadcode, -tabellen en -gegevens niet verwijderen. Geen Auth-instellingen wijzigen; Vercel Cron niet aanzetten.
- Geen functies toevoegen die hier niet staan.

## Technische keuzes (door Claude)
- **Stack:** blijft statische HTML/CSS/JS in `public/` met Node-serverfuncties in `api/` en Supabase (geen build-stap).
- **Data:** Supabase met prefix `sd_`, RLS aan, schrijven via RPC's. Voorstel (Antigravity mag namen of velden aanpassen met een goede reden, zolang alles `sd_` heeft en de eisen kloppen): `sd_instellingen` of een bestaande instellingentabel voor "voorraad bijhouden"; een kolom voor de maker in `sd_activiteiten`; `sd_anytimers` (houder_id, op_id, status `beschikbaar`/`ingezet`/`afgerond`, reden, aangemaakt_door, bron, tijdstippen), `sd_anytimer_correcties`, `sd_bak_soorten` (naam, invoertype, volgorde, actief), `sd_bak_tijden` (soort_id, huisgenoot_id, tienden, ingevoerd_door, bron, aangemaakt_op, verwijderd_op).
- **Twee soorten functies:** voor de telefoon (gebonden aan de ingelogde huisgenoot en admin-controle) en voor de iPad (zonder login, met huisgenoot-id, zelfde patroon als `sd_add_turf`). **Risico dat Josse kent:** iPad-functies zonder login kan technisch iedereen aanroepen die de app-sleutel kent; dat is nu ook zo bij turven en de inzet is een biertje-spel, dus aanvaard. Houd de invoer daarom streng en laat nooit een iPad-functie iets doen dat een ander schaadt buiten het spel (geen meldingen verzenden behalve de agenda-melding aan echte uitgenodigden).
- **Geheimen nodig:** geen.
- **Controles die Claude Code zeker doet:** `npm test`; de migratie lokaal en live (twee keer); rechten (houder, andere huisgenoot, admin, niet ingelogd, iPad-functies) voor elke functie, lokaal gespeeld op een testdatabase; podium en records met verwijderen; geen meldingen verstuurd; oude `main` werkt na de migratie; schermen op 390×844, 430×932 en de iPad-formaten; MacBook-admin; veilige ruimte boven en onder.

## Wat Josse (misschien) zelf moet doen
- Na de controle: de Vercel-preview testen (telefoon én, zodra de iPad is ingesteld, de iPad) en zeggen of het live mag.
- In de admin (tabblad Anytimers) de huidige stand van het whiteboard invoeren.
- Later: de e-mailadressen van de huisgenoten invullen.
