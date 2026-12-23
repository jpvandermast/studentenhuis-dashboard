# Eisen ronde 06: nieuw ontwerp

*App: studentenhuis-dashboard (Huize Simba) · Datum: 23 december 2026 · Opgesteld met Josse in Claude chat. Het ontwerp is goedgekeurd.*

## Afspraken voor deze ronde
- **Soort:** aanpassing (uiterlijk, met een paar afgesproken gedragswijzigingen)
- **Uitvoering:** in één keer
- **Fasering:** niet van toepassing
- **Live zetten:** eerst preview. Josse keurt op zijn iPhone, de huis-iPad en zijn MacBook, want het hele huis gebruikt de app elke dag
- **Branch:** r06-nieuw-ontwerp

## Doel
De app krijgt het goedgekeurde ontwerp op de telefoon, de huis-iPad en de MacBook. Hij wordt rustiger, duidelijker en sneller. Alles wat nu kan, blijft kunnen, en alle gegevens blijven staan.

## Gebruikers en apparaten
- 11 huisgenoten op hun telefoon (390×844), als app op het beginscherm.
- De huis-iPad, liggend aan de muur in de woonkamer (1194×834), altijd aan en door iedereen gebruikt.
- De admin op de MacBook (1440×900).

## Eisen (checklist)

### A. Designsysteem en icoon
- [ ] **A1** Kleuren, letters, ruimte, rondingen en beweging komen uit `docs/ontwerp/thema.css` en `../../Designsysteem/basis.css`, op één plek in de code. — *klaar als:* er in de schermen geen losse kleurcodes meer staan (de eigen kleur per huisgenoot uit de database uitgezonderd) en de oude kleuren en lettertypen weg zijn.
- [ ] **A2** Knop, schakelaar, kaart, regel, veld, paneel, melding, leeg en laden zien er overal hetzelfde uit als in het ontwerp. Iconen zijn Phosphor, in de app zelf opgenomen.
- [ ] **A3** Datum en tijd kies je in een eigen kalender en tijdwiel die onder het veld openklappen. — *klaar als:* nergens de kalender van de browser verschijnt, en een bestaande tijd als 20:03 blijft staan zolang niemand aan het wiel draait.
- [ ] **A4** Het app-icoon is de leeuw uit `docs/ontwerp/icoon.svg`: op het beginscherm, in de browser en bij meldingen. — *klaar als:* de drie iconen in `public/icons/` en een eigen `apple-touch-icon` van 180 vervangen zijn, en `manifest.json` en `theme-color` bij het nieuwe thema passen.
- [ ] **A5** Wie de app al op zijn beginscherm heeft, krijgt vanzelf de nieuwe versie. — *klaar als:* de service worker een nieuwe versie heeft en geen mix van oud en nieuw toont.

### B. Telefoon: Vandaag
- [ ] **B1** Turven staat altijd bovenaan op dezelfde plek. Daaronder Wacht op jou, Deze week en Boodschappen. Rechtsboven het belletje.
- [ ] **B2** "Ongedaan maken" na een turf blijft 10 minuten staan, zoals nu.
- [ ] **B3** Wacht op jou toont open vragen: samen eten (Ja / Misschien / Nee), activiteiten, datumprikkers en ruilverzoeken. De eerste twee staan er, de rest achter een knop.
- [ ] **B4** Een nieuwe activiteit of samen eten verschijnt één keer per persoon op dat apparaat als pop-up, één voor één. Antwoord je, dan komt de volgende. Bij "Later" of sluiten blijft de vraag onder Wacht op jou staan. — *klaar als:* hij na sluiten en opnieuw openen van de app niet terugkomt, en je eigen nieuwe activiteit geen pop-up geeft.
- [ ] **B5** Wie nog geen verjaardag heeft ingevuld, krijgt die vraag eerst, zoals nu. Er staat geen grap meer bij verjaardagen.

### C. Telefoon: Turven
- [ ] **C1** Schakelaar Turven / Bak tijden / Anytimers. Turven heeft drankjes, jouw kaart, voor een ander, activiteit en jaaroverzicht. Voorraad is alleen te zien als die aanstaat.
- [ ] **C2** Bak tijden: per drank een podium en daaronder de rest op volgorde, jij in oranje. Wie geen tijd heeft, staat er niet in. — *klaar als:* iedereen met een tijd bij die drank te vinden is, en een tik op een naam al zijn tijden toont.
- [ ] **C3** Onder het podium staan Laatste records (alle dranken) en Jouw tijden (de gekozen drank).
- [ ] **C4** Een bak tijd verwijderen kan alleen de persoon van wie de tijd is, of de admin. Wie een tijd voor een ander invoert, kan hem alleen direct daarna weghalen via "Ongedaan maken". — *klaar als:* de server dit controleert en niet alleen het scherm.
- [ ] **C5** Anytimers: Van jou, Op jou en Laatst ingezet, met alleen de 3 nieuwste. De knop "Afgerond" vervalt: inzetten is meteen klaar.
- [ ] **C6** Een ingezette anytimer kan ongedaan gemaakt worden: direct via de melding, en later door hem in Laatst ingezet aan te tikken. Anytimers verlopen nooit. Oude die op "afgerond" staan tellen als ingezet, maar kunnen niet meer terug.

### D. Telefoon: Taken
- [ ] **D1** Schakelaar Mijn taak / Rooster / Ruilen. Op elke taak kun je tikken voor de uitleg, ook in de komende 3 maanden. De aparte knop met alle beschrijvingen vervalt.
- [ ] **D2** Mijn taak en Rooster hebben de knop "Komende 3 maanden" (13 weken), met Van mij / Iedereen.
- [ ] **D3** Twee taken of geen taak in een week staat er als gewone zin, zonder waarschuwing.
- [ ] **D4** Ruilen is één paneel in plaats van vier stappen. De regels voor wat je mag ruilen blijven zoals nu.
- [ ] **D5** Een goedgekeurde ruil die nog moet komen staat onder Geruild, met Wijzigen en Terugdraaien. De ander moet akkoord geven. Tot dan, en bij nee, blijft de ruil staan. Bij Wijzigen vervangt de nieuwe ruil de oude pas na akkoord, in één keer. — *klaar als:* het rooster nooit half gewijzigd is, ook als twee mensen tegelijk iets doen.
- [ ] **D6** De ander ziet zo'n vraag bij Ruilen en Wacht op jou, en krijgt dezelfde soort melding als bij een ruilverzoek.
- [ ] **D7** Alleen de twee ruilers of de admin kunnen een ruil terugdraaien. De admin kan het direct. — *klaar als:* de server een ander, of iemand zonder login, weigert. Nu controleert `sd_undo_ruil` dat niet.
- [ ] **D8** De checker houdt alles wat hij nu kan, op een eigen regel onder Mijn taak.

### E. Telefoon: Agenda, Meer en inloggen
- [ ] **E1** Schakelaar Lijst / Maand / Prikkers. De lijst loopt een maand vooruit vanaf vandaag, met "Nog een maand".
- [ ] **E2** Het plusje opent één keuze: activiteit, samen eten, woonkamer of datumprikker. Alle velden en rechten van nu blijven, ook de waarschuwing bij een dubbel geboekte woonkamer.
- [ ] **E3** Meer heeft Van het huis, Deze app, Account en Beheer, en vervangt het tandwiel. Alles uit de huidige instellingen is er te vinden, ook het vernieuwen van de agenda-link en de uitleg als meldingen nog niet kunnen.
- [ ] **E4** Inloggen: namen in twee kolommen, daarna het wachtwoord. Wachtwoord vergeten, de beheerlogin en het instellen van de huis-iPad blijven bereikbaar.

### F. Huis-iPad
- [ ] **F1** Balk links met Turven, Bak tijden, Anytimers, Taken, Agenda en Meer.
- [ ] **F2** Turven is het beginscherm: een tik op een naamkaart is +1. Rechts de klok, de laatste turf met "Ongedaan maken" (10 minuten), vandaag, boodschappen en het maandtotaal.
- [ ] **F3** Anytimers is het whiteboard: de kolom is van wie, de rij is op wie. Een tik op een vakje geeft inzetten of er een bij.
- [ ] **F4** Taken toont kaarten per taak. Een tik geeft de uitleg en "Ik ben <naam>, taak afvinken".
- [ ] **F5** Agenda toont een grote maand met de titels in de dag. Toevoegen kan. Op vragen en prikkers antwoorden doe je op je telefoon.
- [ ] **F6** "Wie ben je?" komt alleen bij toevoegen aan agenda en boodschappen. De keuze vervalt als het venster sluit, en anders na 60 seconden.
- [ ] **F7** Na 5 minuten niets doen gaat hij terug naar Turven. Een half ingevuld venster sluit dan. Beheer gaat na 10 minuten dicht, zoals in het ontwerp.
- [ ] **F8** Donker gaat vanzelf aan van 20:00 tot 08:00 (Nederlandse tijd), en is uit te zetten onder Meer. — *klaar als:* het op het moment zelf wisselt zonder verversen, ook als het scherm openstaat. Overdag is hij licht.
- [ ] **F9** Er verschijnen geen pop-ups en niets persoonlijks. Het scherm blijft aan, zoals nu.

### G. MacBook (beheer)
- [ ] **G1** Balk links in groepjes: Overzicht. Huis: Huisgenoten, Boodschappen. Turven: Turven, Drankjes, Maand afsluiten, Anytimers, Bak tijden. Planning: Taken, Agenda. App: Meldingen, Instellingen.
- [ ] **G2** Overzicht begint met wat er te doen is: wie geen account heeft, maand afsluiten, verjaardag mist. Daarna taken, maandtotaal, laatst geturfd en wat eraan komt.
- [ ] **G2b** De teksten over de maandafsluiting kloppen met `vercel.json` op `main`. De automatische afsluiting wordt los van deze ronde aangezet (`docs/maandafsluiting-aanzetten.md`). — *klaar als:* "Gaat vanzelf op de 1e" er alleen staat als `/api/monthly-close` in de planning staat.
- [ ] **G3** Gegevens staan in tabellen. Een klik op een regel opent de details in een paneel rechts, en de tabel blijft zichtbaar. Dat werkt ook met het toetsenbord.
- [ ] **G4** Alles wat nu in beheer kan, kan nog steeds. — *klaar als:* het rapport per functie zegt waar hij nu zit. Minimaal:
  - **Huisgenoten:** toevoegen, wijzigen, volgorde, woont hier niet meer, e-mail, verjaardag, account maken, wachtwoord terugzetten.
  - **Turven:** correctie maken, een oude turf weghalen, voorraad aan of uit, voorraad tellen en de laatste voorraadwijzigingen.
  - **Drankjes:** toevoegen, prijs, volgorde, standaard, uit gebruik.
  - **Maand afsluiten:** handmatig afsluiten, opnieuw proberen, afgesloten maanden en de logboeken.
  - **Anytimers en bak tijden:** aantallen aanpassen met de laatste aanpassingen, dranken toevoegen, verbergen, terugzetten en sorteren.
  - **Taken:** status, direct ruilen, startweek, startvolgorde, vaste ruilen, namen en uitleg.
  - **Agenda en boodschappen:** alles toevoegen, wijzigen en verwijderen.
  - **Meldingen:** tijden, vakantiepauze, testmelding, logboek.

### H. Ongedaan maken en vragen vooraf
- [ ] **H1** Wat je kunt terugdraaien gebeurt direct, met 6 seconden "Ongedaan maken". — *klaar als:* Ongedaan maken alles precies terugzet, ook na verversen.
- [ ] **H2** Sluit iemand de app binnen die 6 seconden, dan gaat het verwijderen gewoon door. Mislukt het, dan komt het terug met een melding.
- [ ] **H3** Vooraf vragen alleen bij wat niet terug kan: maand afsluiten, wachtwoord terugzetten, account maken en een nieuwe agenda-link.

### I. Gegevens
- [ ] **I1** Alle bestaande gegevens blijven staan en zijn in het nieuwe ontwerp te zien: turven, bedragen, bak tijden, anytimers, taken, ruilen, agenda, boodschappen, verjaardagen, accounts, voorkeuren en instellingen per toestel. — *klaar als:* het aantal rijen in elke `sd_`-tabel vóór en na de migratie gelijk is. Dat controleert Claude Code.
- [ ] **I2** De huidige live app blijft werken zolang de preview gekeurd wordt. Beide gebruiken dezelfde database. — *klaar als:* `supabase/migration_r06.sql` alleen iets toevoegt (nieuwe functies met een nieuwe naam) en bestaande functies niet verandert. Het dichtzetten van oude rechten (C4, D7) staat apart in `supabase/migration_r06_na_live.sql`, die Claude Code pas na het mergen uitvoert.

### Z. Algemeen
- [ ] **Z1** Elk scherm heeft leeg, laden, laden mislukt en geen verbinding, zoals in het ontwerp. Zonder verbinding kun je alleen turven, en die turven komen later vanzelf aan, zoals nu.
- [ ] **Z2** 390×844, 320×640, 1194×834, 1024×768 en 1440×900, licht en donker: geen horizontale scroll en 0 console-fouten. Tikvlakken minstens 44 hoog op de telefoon, 56 op de iPad en 36 op de MacBook. Alleen de vakjes van de maandkalender op 320 breed en van het whiteboard op 1024 breed mogen kleiner zijn, met minstens 36.
- [ ] **Z3** Alles wat hierboven niet genoemd is, blijft werken zoals nu: het belletje, meldingen die direct het juiste scherm openen, wijzigingen van een ander die vanzelf binnenkomen, de agenda-link en de maandafsluiting.
- [ ] **Z4** `DESIGN.md` heeft onder "Zo zit het in de code" waar alles staat. `AGENTS.md` verwijst naar `DESIGN.md` en het algemene designsysteem, en de beschrijving van de indeling klopt weer. `README.md` is bijgewerkt.

## Bijzondere situaties
- Twee mensen tikken tegelijk → allebei de turven tellen. Dubbel tikken op de iPad telt twee keer en is allebei terug te draaien.
- Een huisgenoot is uit huis → zijn oude gegevens blijven, hij staat niet meer in keuzelijsten.
- Een taak is al gedaan of de week is voorbij → die ruil kan niet meer terug, met een duidelijke zin.
- Lange namen en omschrijvingen → lopen door of worden netjes afgekort, niets valt over iets anders heen.

## Stijl
- `DESIGN.md`, daarna `../../Designsysteem/01-regels.md`. Bij verschil gaat `DESIGN.md` voor.
- `docs/ontwerp/r06-ontwerp.html` is de maatstaf voor het uiterlijk. Bovenaan kies je het toestel, donker, de pop-up en de toestand (leeg, laden, mislukt, geen internet).
- Datums, aantallen, bedragen en e-mailadressen in het ontwerp zijn voorbeeldinhoud.
- Wat bij G4 staat maar niet getekend is, bouw je met dezelfde onderdelen: een regel of tabel, met de details in het zijpaneel.

## Extra skills
Allemaal **Handig** en al geïnstalleerd. Antigravity las ze bij Remontada ronde 02. Kan er een niet gelezen worden, bouw dan door en meld het.
- **apple-design** — repo: `dickwu/apple-design-skill` — waarvoor: Apple-stijl. In Antigravity: ja.
- **mobile-native** en **break-ui** — repo: `emilkowalski/skills` — waarvoor: laten voelen als een echte app, en testen met lange namen en lege lijsten. In Antigravity: ja.
- **ui-ux-pro-max** — repo: `nextlevelbuilder/ui-ux-pro-max-skill` — waarvoor: controlelijst voor app-schermen. In Antigravity: ja.

## Niet doen (buiten deze ronde)
- Geen andere tijden of planning voor meldingen, en de planning van de maandafsluiting niet aanraken.
- Geen nieuwe functies. Ideeën komen als suggestie in het rapport.

## Randvoorwaarden
- **Data:** Supabase met prefix `sd_`, RLS aan, alleen toevoegen. Migraties voert alleen Claude Code uit, na de controle.
- **Techniek:** aan Neon overgelaten. De bestaande stack blijft: gewone HTML, CSS en JavaScript zonder build-stap.
- **Tests:** tests over de oude indeling of teksten mogen mee veranderen met deze eisen, maar elke controle erin blijft bestaan. Zet per aangepaste test in het rapport wat en waarom.
- Geen echte meldingen of mails: alleen de mock-server en `dry_run`.

## Wat Josse zelf moet doen
- De preview bekijken op zijn iPhone, de huis-iPad en de MacBook, en zeggen of hij live mag. **Let op:** de preview gebruikt de echte gegevens. Een turf in de preview telt dus echt.
- Is het nieuwe icoon na het live zetten niet zichtbaar, dan de app van het beginscherm halen en opnieuw toevoegen. Een iPhone vernieuwt een icoon niet altijd vanzelf.
