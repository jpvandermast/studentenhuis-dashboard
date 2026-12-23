# Eisen ronde 07: wie drinkt mee op een huisavond

*App: Huize Simba (studentenhuis-dashboard) · Datum: 23 december 2026 · Opgesteld met Josse in Claude chat*

## Afspraken voor deze ronde
- **Soort:** aanpassing
- **Uitvoering:** in één keer
- **Fasering:** niet van toepassing
- **Live zetten:** eerst preview
- **Branch:** r07-huisavond-drinkers
- **Haast:** de eerstvolgende maandafsluiting draait op 1 januari 2027 over december.

## Doel
Wie niet drinkt, moet niet meebetalen aan het bier van een huisavond. De beheerder moet achteraf kunnen rechtzetten wie erbij was en wie meedronk.

## Gebruikers en apparaten
- Beheerder (Josse): telefoon (390×844) en Beheer op MacBook.
- Huisgenoten: telefoon; huis-iPad voor turven.

## Eisen (checklist)

### A. Wie was erbij en wie drinkt
- [ ] **A1** De beheerder kan per huisactiviteit huisgenoten toevoegen aan of weghalen uit "erbij", ook als de activiteit al begonnen of voorbij is, en ook voor wie "nee" zei of niet antwoordde — *klaar als:* na opslaan klopt de lijst op telefoon en in Beheer.
- [ ] **A2** Iedereen die erbij is, drinkt standaard mee, ook wie later wordt toegevoegd.
- [ ] **A3** De beheerder kan per activiteit iemand die erbij is op "drinkt niet" zetten, en weer terug — *klaar als:* de keuze bewaard blijft na herladen.
- [ ] **A4** Dit kan op de telefoon (bij de activiteit) en in Beheer. Alleen de beheerder kan het; de server weigert het voor anderen.
- [ ] **A5** Aanpassen kan tot de maand van de turven is afgesloten. Daarna zijn de lijst en de keuzes alleen te lezen, met uitleg waarom.
- [ ] **A6** Aanpassen door de beheerder stuurt geen meldingen of pop-ups naar huisgenoten.

### B. Kosten
- [ ] **B1** Het bier van een huisactiviteit wordt alleen verdeeld over wie erbij is én meedrinkt, tot op de cent. Wie "drinkt niet" staat, betaalt niets van die avond.
- [ ] **B2** Heeft niemand "erbij", dan tellen alle genodigden mee, zoals nu. Ook dan kan de beheerder per persoon "drinkt niet" kiezen.
- [ ] **B3** Is er bier geturfd op een activiteit, dan moet er minstens één drinker zijn — *klaar als:* de laatste drinker uitzetten of weghalen wordt geweigerd met een duidelijke zin.
- [ ] **B4** De maandafsluiting, de mails (fiscus en persoonlijk), het maandoverzicht en het jaaroverzicht gebruiken deze verdeling. Ieders eigen deel staat apart vermeld, zoals nu.
- [ ] **B5** Al afgesloten maanden veranderen niet. Huisavonden in december 2026 die nog niet zijn afgesloten, volgen de nieuwe regel.

### C. Zien
- [ ] **C1** Bij de activiteit ziet elke huisgenoot wie erbij is, wie niet meedrinkt, hoeveel bier er geturfd is en wat zijn eigen deel tot nu toe is.

### D. Turven
- [ ] **D1** Turven voor een huisavond blijft alleen bier. Er komen geen andere producten bij.
- [ ] **D2** De zin in het turfpaneel klopt met de nieuwe regel ("gedeeld door wie meedrinkt").

### E. Vandaag
- [ ] **E1** "Deze week" toont ook woonkamerreserveringen en beantwoorde samen-eten, alles op datum en tijd (vandaag bovenaan), zonder grens van 3 activiteiten, zoals in `docs/ontwerp/r06-ontwerp.html`. Staat dit al op `main`, dan alleen controleren.

## Bijzondere situaties
- Bier geturfd nadat iemand op "drinkt niet" staat → die keuze blijft gelden.
- Iemand wordt uit "erbij" gehaald en later weer toegevoegd → drinkt weer mee.
- Huisgenoot verandert zelf zijn antwoord na een aanpassing door de beheerder → de "drinkt niet"-keuze blijft staan zolang hij erbij is.
- Ongedaan gemaakte turven tellen niet mee.
- Geen internet → aanpassen kan niet, met een duidelijke melding.

## Stijl
- Volg `DESIGN.md` en `04 Apps/Designsysteem/01-regels.md`. Bij verschil gaat `DESIGN.md` voor.
- Er is geen nieuw ontwerp: gebruik de bestaande onderdelen (rijen, schakelaar met twee delen, panelen).
- `DESIGN.md` is bijgewerkt en er staan geen losse kleurcodes in de schermen.

## Niet doen (buiten deze ronde)
- Geen andere producten bij huisavondturven, geen aparte alcohol-instelling per product.
- Geen vaste "drinkt nooit"-instelling per persoon.
- Geen functies die hier niet staan. Ideeën komen als suggestie in het rapport.

## Randvoorwaarden
- **Data:** Supabase met prefix `sd_`, RLS aan, migratie additief en idempotent.
- **Techniek:** aan Neon overgelaten; de bestaande stack blijft.
- Nooit een echte maandafsluiting draaien of echte meldingen of mails versturen als test.

## Wat Josse zelf moet doen
- De preview bekijken en akkoord geven.
