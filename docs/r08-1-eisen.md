# Eisen ronde 08: vuilnis twee keer, prijs met ingangsdatum en anytimers in huis

*App: Huize Simba (studentenhuis-dashboard) · Datum: 29 december 2026 · Opgesteld met Josse in Claude chat*

## Afspraken voor deze ronde
- **Soort:** aanpassing
- **Uitvoering:** in één keer
- **Fasering:** niet van toepassing
- **Live zetten:** direct mergen
- **Plancontrole:** ja, omdat het gaat om geld, weekregels en een andere opzet van wat er per taak wordt bewaard
- **Branch:** r08-vuilnis-prijs-anytimers

## Doel
Vuilnis moet twee keer per week weg, en de app moet dat ook twee keer bijhouden. Wie twee taken heeft, vinkt ze los van elkaar af. De beheerder kan een prijs met terugwerkende kracht laten gelden. Iedereen kan zien wie een anytimer op wie heeft.

## Gebruikers en apparaten
- 11 huisgenoten op hun telefoon (vooral iPhone, app op het beginscherm), elke dag.
- Huis-iPad, liggend.
- Beheerder (Josse): MacBook, en telefoon.

## Begrippen
- **Taakweek:** zaterdag t/m vrijdag, genoemd naar de maandag. Dat blijft zo.
- **Beurt:** vuilnis heeft per taakweek twee beurten: maandag en vrijdag. Elke andere taak heeft één beurt.

## Eisen (checklist)

### A. Taken los van elkaar
- [ ] **A1** Afvinken geldt voor één taak, niet voor de persoon. *Klaar als:* iemand met badkamer en woonkamer vinkt badkamer af, en woonkamer blijft "Nog open", ook na herladen.
- [ ] **A2** Dit klopt overal waar een status staat: Vandaag, Mijn taak, Rooster, het taakpaneel, Checken, de huis-iPad en Beheer (Overzicht en Taken).
- [ ] **A3** De checker en de beheerder zetten "Gedaan", "Nog open", "Vrij" en "Door een ander" per taak, en bij vuilnis per beurt. Eén taak aanpassen verandert de andere taak van dezelfde persoon niet.
- [ ] **A4** Op Vandaag heeft elke taak een eigen regel met zijn eigen status.
- [ ] **A5** Wie twee taken heeft, krijgt op maandag en dinsdag één melding waarin alle taken staan waar het om gaat. Op dinsdag zijn dat alleen de taken die nog open staan. *(Nu noemt de melding maar één taak.)*

### B. Vuilnis twee keer
- [ ] **B1** Bij vuilnis staan twee regels, Maandag en Vrijdag, elk met een eigen knop "Afvinken" of "Toch niet gedaan". Dit geldt op Mijn taak, in het taakpaneel en op de huis-iPad.
- [ ] **B2** Maandag kan vanaf zondag, zoals nu, t/m vrijdag van die taakweek.
- [ ] **B3** Vrijdag kan van donderdag t/m zondag. Daarvoor staat er "Kan vanaf donderdag" zonder knop. De server weigert het buiten die dagen ook, behalve voor de beheerder.
- [ ] **B4** De status is "Nog open", "1 van 2" of "Gedaan". Vuilnis telt pas als klaar bij "x van 7 klaar" als beide beurten gedaan of vrijgesteld zijn.
- [ ] **B5** Op zaterdag en zondag, als de nieuwe taakweek al loopt, ziet degene die vuilnis had de vrijdagbeurt nog. Op Mijn taak staat hij onder "Vorige week", op Vandaag als eigen regel en op de huis-iPad als regel boven de kaarten. Vanaf maandag is die regel weg. Dit geldt ook als hij gedaan is, zodat "Toch niet gedaan" nog kan.
- [ ] **B6** Bij Checken staan "Vuilnis, maandag" en "Vuilnis, vrijdag" apart.

### C. Meldingen voor vuilnis (alles 17:00, met de bestaande planning)
- [ ] **C1** Maandag: de gewone melding "Huistaak vandaag", zoals nu.
- [ ] **C2** Dinsdag: een herinnering als de maandagbeurt nog open staat.
- [ ] **C3** Vrijdag: de melding zoals nu, maar niet als de vrijdagbeurt al gedaan of vrijgesteld is.
- [ ] **C4** Zaterdag: een nieuwe herinnering als de vrijdagbeurt nog open staat. Die gaat naar wie vuilnis had in de week die net voorbij is, niet naar wie nu aan de beurt is.
- [ ] **C5** Niemand krijgt een melding dubbel, ook niet als de planning twee keer draait. De zaterdagmelding staat ook in de meldingenlijst in de app.
- [ ] **C6** De checker krijgt per afgevinkte taak of beurt de melding die hij nu ook krijgt, met de juiste naam (bijvoorbeeld "vuilnis van vrijdag").

### D. Prijs met ingangsdatum (Beheer, Drankjes)
- [ ] **D1** In het paneel van een bestaand drankje staat onder de prijs altijd "Geldt vanaf", standaard vandaag. Een tik opent de bestaande kalender.
- [ ] **D2** Je kunt vandaag kiezen of een eerdere dag, tot en met de eerste dag na de laatst afgesloten maand. Dagen in de toekomst en in een afgesloten maand kun je niet kiezen. De server controleert dit ook.
- [ ] **D3** Na opslaan hebben alle turven van dat drankje vanaf 00:00 (Nederlandse tijd) op die dag de gekozen prijs. Turven van vóór die dag veranderen niet. Nieuwe turven krijgen de nieuwe prijs.
- [ ] **D4** Dit geldt ook voor turven op een huisactiviteit en voor correcties van de beheerder. Het lopende maandtotaal, ieders eigen deel, het jaaroverzicht en de maandafsluiting kloppen daarna tot op de cent.
- [ ] **D5** Vóór het opslaan staat er hoeveel drankjes een andere prijs krijgen, hoeveel het huis samen meer of minder betaalt, en dat afgesloten maanden niet veranderen. Verandert er niets, dan staat dat er.
- [ ] **D6** Het werkt ook als de prijs gelijk blijft en alleen de datum eerder is. *Klaar als:* prijs staat op € 0,40, een deel van de maand is geturfd voor € 0,52, je kiest 1 december en alles vanaf 1 december staat op € 0,40.
- [ ] **D7** Verander je alleen naam, verpakking, drempel of volgorde en blijft "Geldt vanaf" op vandaag, dan verandert er geen enkele turf.
- [ ] **D8** Na opslaan staat er 6 seconden "Ongedaan maken". Tik je daarop, dan zijn de oude prijs en alle oude turfprijzen precies terug.
- [ ] **D9** Alleen de beheerder kan dit. De server weigert het voor anderen.

### E. Anytimers in huis
- [ ] **E1** Op de telefoon staat bij Turven, Anytimers, onder "Op jou" de knop "Anytimers in huis". Het overzicht staat dus niet standaard in beeld.
- [ ] **E2** De knop opent een paneel met het hele bord: kolom is van wie, rij is op wie, net als op de huis-iPad en in Beheer, met dezelfde aantallen.
- [ ] **E3** Je kunt er niets aanpassen: een tik op een vakje doet niets.
- [ ] **E4** Je eigen naam is gemarkeerd. Alle 11 namen zijn voluit te lezen en het bord past zonder zijwaarts scrollen op 390 en 320 breed.
- [ ] **E5** De knop is er ook als je zelf geen anytimers hebt.

### F. Onderste balk op de telefoon
- [ ] **F1** De balk onderaan staat op elk scherm precies even hoog: bij het openen van de app op Vandaag, na het wisselen van tab, na scrollen, na het sluiten van een paneel of toetsenbord en als je terugkomt in de app. *Nu staat hij bij het openen op Vandaag te hoog en zakt hij pas als je een andere tab opent (iPhone, app op het beginscherm).*
- [ ] **F2** Zoek de echte oorzaak en leg die in één of twee zinnen uit in het rapport. Geen vaste correctie in pixels die alleen op één toestel klopt.

### G. Vastleggen
- [ ] **G1** `DESIGN.md` is bijgewerkt en er staan geen losse kleurcodes in de schermen.

## Voorbeelden bij de lastige regels
- **Gewone week (ma 28 dec):** maandagbeurt gedaan op zondag 27, vrijdagbeurt op donderdag 31. Dan komt er geen herinnering op dinsdag, geen melding op vrijdag en niets op zaterdag.
- **Vergeten:** vrijdagbeurt nog open op zaterdag 2 jan om 17:00. De persoon van de week van 28 dec krijgt de herinnering en kan t/m zondag 3 jan 23:59 afvinken. Op maandag 4 jan is de regel weg en blijft in de gegevens staan dat hij niet gedaan is.
- **Prijs:** bier is € 0,52, vanaf 23 dec € 0,40. Zet de beheerder op 29 dec € 0,45 met "Geldt vanaf" 20 dec, dan blijft alles t/m 19 dec € 0,52 en wordt alles vanaf 20 dec € 0,45, ook wat op € 0,40 stond.

## Bijzondere situaties
- **Ruilen halverwege de week:** wat gedaan is, blijft gedaan. De open beurt gaat naar wie de taak overneemt, met de meldingen erbij. Vuilnis ruil je altijd als hele taak.
- **De week waarin dit live gaat:** alles wat al is afgevinkt blijft gedaan. Bij vuilnis telt dat als de maandagbeurt; vrijdag staat nog open. Eerdere weken veranderen niet en geven geen meldingen.
- **Telefoon met nog de oude versie van de app:** mag niet vastlopen en nooit een tweede taak meevinken.
- **Turf zonder internet, later verstuurd:** krijgt de prijs die gold op het moment van turven, volgens de laatst gekozen ingangsdatum.
- **Maand sluit af terwijl het paneel open staat:** opslaan met een datum in die maand wordt geweigerd met een duidelijke zin, en er verandert niets.
- **Iemand turft tijdens het opslaan van een prijs:** die turf krijgt ook de juiste prijs.
- **Ongedaan gemaakte turven** tellen niet mee in D5.
- **Geen internet:** afvinken en prijzen aanpassen kan niet, met de bestaande zin. Anytimers in huis toont wat al geladen is.

## Stijl
- Volg `DESIGN.md` en `04 Apps/Designsysteem/01-regels.md`. Bij verschil gaat `DESIGN.md` voor.
- `docs/ontwerp/r08-ontwerp.html` is de maatstaf voor wat er in deze ronde verandert. Namen, aantallen en taakuitleg daarin zijn voorbeeldinhoud. De zwart-witte knoppen helemaal bovenaan horen bij het voorbeeld, niet bij de app. Al het andere blijft zoals in `r06-ontwerp.html`.

## Niet doen (buiten deze ronde)
- Geen prijs die pas in de toekomst ingaat, en geen lijst met oude prijzen in beeld.
- Geen tweede beurt voor andere taken.
- Geen andere tijden voor bestaande meldingen.
- De 22 biertjes van 8 t/m 18 december 2026 staan al op € 0,40. Dat is op 29 december in de database gedaan; niet nog eens doen.
- Geen functies die hier niet staan. Ideeën komen als suggestie in het rapport.

## Randvoorwaarden
- **Data:** Supabase met prefix `sd_`, RLS aan, migratie additief en idempotent.
- **Techniek:** aan Neon overgelaten; de bestaande stack blijft.
- Nooit een echte maandafsluiting draaien en nooit echte meldingen of mails versturen als test.

## Wat Josse zelf moet doen
- Na het live zetten op zijn iPhone kijken of de balk onderaan overal even hoog staat (F1). Dat is op een computer niet volledig te testen.
