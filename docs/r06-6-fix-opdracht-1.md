# Fix-opdracht 1 van max 2: ronde 06

Claude Code heeft ronde 06 gecontroleerd (zie `docs/r06-5-review.md`, Controle 1). Het ontwerp is goed: laat het uiterlijk zoals het is. De koppeling tussen de schermen en de bestaande modules is stuk. De nummers hieronder zijn dezelfde als in de review.

## Regels
- Werk op branch `r06-nieuw-ontwerp` (haal eerst de laatste versie op).
- Los alleen de punten hieronder op. Bouw niets anders.
- Bestaande tests niet aanpassen om ze groen te krijgen. Nieuwe tests toevoegen mag en moet (punt 0).
- Niet mergen, geen SQL uitvoeren, geen echte meldingen of mails, `/api/monthly-close` nooit aanroepen. Geen vragen stellen.
- Laat `docs/_vervallen/` en `docs/maandafsluiting-aanzetten.md` met rust.
- Zet je resultaat onder "Fixronde 1" in `docs/r06-4-rapport.md` en eindig met de korte prompt voor Claude Code (vermeld: fixronde 1 van max 2).

## De gemeenschappelijke oorzaak
Schermen roepen functies aan die niet bestaan, of met argumenten in de verkeerde volgorde. De mock-server accepteert dat, en de tests zoeken alleen naar tekst. Vergelijk daarom **elke** aanroep `SD.<module>.<functie>(…)` met de echte functie, niet alleen de plekken hieronder. De werkende oude aanroepen staan in `git show origin/main:public/js/app.js`.

## Op te lossen
### 0. Vangnet (eerst doen)
- **Wat er mis is:** 101 groene tests terwijl de app niet laadt.
- **Klaar als:** er een test is die faalt bij een aanroep naar een niet-bestaande `SD.<module>.<functie>`, en de mock-server een fout geeft (HTTP 400) bij een ongeldige `p_client_created_at`, een onbekende `p_bron`, of een ontbrekend verplicht veld (zoals `p_datum`). Beide falen aantoonbaar op commit `abff636`.

### 1. De app laadt niet (B1, F2, ernst hoog)
- **Wat er mis is:** telefoon en iPad tonen "Laden lukt niet". Een turf wordt opgeslagen maar geeft een foutmelding, zodat mensen dubbel turven.
- **Waarom:** `SD.offline.setCachedState` bestaat niet; de functie heet `setServerState`.
- **Waar:** `public/js/app.js:107,146,553`
- **Klaar als:** beide toestellen openen met gegevens en een turf geen foutmelding geeft.
- **Let op:** controleer ook wat `sd_add_turf` in `supabase/migration_r02.sql` echt teruggeeft. In de mock staan twee versies van die functie. Zet alleen een volledige dashboardstand in `setServerState`, en haal hem anders opnieuw op.

### 2. Turven met verkeerde gegevens (C1, F2, hoog)
- **Wat er mis is:** `addTurf(hg.id, prod.id, client_id, bron)` zet "telefoon" in `p_client_created_at`. De echte database verwacht daar een tijd. `addActiviteitTurf` krijgt een product-id waar het aantal hoort.
- **Waar:** `public/js/app.js:104,200`; signaturen in `public/js/api.js:44,813`
- **Klaar als:** het verzoek een geldige tijd of `null` heeft, de juiste `p_bron` (`telefoon`, `tablet` of `offline`) en bij een activiteit het juiste aantal.

### 3. Offline turven en vanzelf verversen (Z1, Z3, hoog)
- **Wat er mis is:** `SD.offline.syncPending` bestaat niet, dus de wachtrij wordt nooit verstuurd, ook niet na herladen. Ook weg: de twee intervallen, verversen bij `visibilitychange`, versturen bij opstarten en `isOnline = false` bij een netwerkfout tijdens het verversen.
- **Waar:** `public/js/app.js` (`bindGlobalEvents`, `init`, `refreshState`), `public/js/voorraad.js:155` (`SD.app.setOnline` bestaat niet meer)
- **Tip:** neem `flushOfflineQueue` en de timers over uit `origin/main:public/js/app.js` (rond regel 955-1029 en 1295-1335).
- **Klaar als:** 3 turven zonder internet na het terugkomen van internet precies één keer aankomen met hun eigen tijdstip en `p_bron: 'offline'`, ook als de app tussendoor herladen is.

### 4 en 5. Samen eten en woonkamer opslaan (E2, F5, G4, hoog)
- **Wat er mis is:** de aanroepen geven losse waarden, maar de functies verwachten één object. Telefoon en beheer crashen en de knop blijft uitgeschakeld. De iPad-woonkamer verstuurt geen datum en tijd.
- **Waar:** `public/js/r04-ui.js:450,590,591`; signaturen in `public/js/api.js:981,1013,1026`
- **Klaar als:** toevoegen en wijzigen werkt op de telefoon en in beheer, toevoegen werkt op de iPad, en een fout de knop weer vrijgeeft.

### 6. Meldingen aan- en uitzetten (E3, hoog)
- **Wat er mis is:** `SD.pushUi.isSubscribed`, `subscribe` en `unsubscribe` bestaan niet. De schakelaar toont alleen "Meldingen worden ingesteld in Safari/Chrome."
- **Waar:** `public/js/settings.js:486,509`, `public/js/push-ui.js`
- **Klaar als:** de schakelaar de echte stand toont en aan, uit en testmelding werken, met uitleg als het toestel het niet kan. De toestemmingsvraag moet direct uit de tik komen, anders weigert een iPhone.

### 7. Verversen tekent het verkeerde scherm (B1, B3, F2, Z3, hoog)
- **Wat er mis is:** ga naar Taken, dan naar Vandaag (of op de iPad naar Turven) en laat `SD.huistaken.loadState(null)` lopen: het scherm verandert in Taken. Omgekeerd blijft Wacht op jou leeg tot er toevallig opnieuw getekend wordt.
- **Waarom:** modules onthouden een container die ze met andere tabs delen.
- **Waar:** `public/js/huistaken.js:121`; controleer hetzelfde patroon in `anytimers.js`, `bak-tijden.js`, `agenda.js` en `r04-ui.js`.
- **Klaar als:** één plek bepaalt welk scherm getekend wordt, elke verversing het scherm tekent dat open is, en getypte tekst en een open paneel daarbij blijven staan.

### 8. iPad-agenda wordt telefoonscherm (F5, hoog)
- **Wat er mis is:** een dag aantikken roept `renderAgendaPage(container, { mode: 'mobiel' })` aan.
- **Waar:** `public/js/agenda.js`, de `onChange` van `#ag-ipad-cal`
- **Klaar als:** de grote maand blijft staan en rechts de gekozen dag verschijnt.

### 9. Datumprikker op de iPad (F5, E2, middel)
- **Wat er mis is:** de keuze staat er, maar `sd_create_datumprikker` weigert zonder login.
- **Klaar als:** de keuze "Datumprikker" niet meer in Toevoegen op de iPad staat. De rechten blijven zoals nu; voeg geen nieuwe serverfunctie toe.

### 10. Beheer-agenda verwijdert direct (H1, G4, hoog)
- **Wat er mis is:** `var req = SD.api.delete…()` start het verwijderen meteen. "Ongedaan maken" doet niets, terwijl het item echt weg is. De regel blijft ook nog in de tabel staan.
- **Waar:** `public/js/macbook.js`, `renderAgenda`: `data-mag-del`, `#mae-del` (samen eten en woonkamer). Bij `data-mag-pr-del` en `#mae-del` voor activiteiten ontbreken `onUndo` en `onRollback`.
- **Klaar als:** de regel direct verdwijnt, het verzoek pas na 6 seconden gaat, Ongedaan maken alles terugzet zonder verzoek, en een mislukking de regel terugzet met een melding.

### 11. Beheer: kleine gaten (G4, middel)
- Anytimer-aanpassingen: lees `oud_aantal`, `nieuw_aantal` en `notitie` (nu `oude_aantal`, `nieuwe_aantal`, `reden`, dus altijd "0 → 0").
- Opslaan zonder foutafhandeling: elke actie toont een melding als hij mislukt. Nu zegt een huisgenoot opslaan "opgeslagen", ook als e-mail of verjaardag mislukte.
- Persoonlijke mail opnieuw sturen naar één persoon ontbreekt (stond in `origin/main:public/js/admin.js:1248`, `resend_personal_mails` met huisgenoot-id).

### 12. Ruil wijzigen op de server (D5, hoog)
- **Wat er mis is:** `sd_r06_respond_ruil_aanpassing` controleert bij `wijzigen` niet of de nieuwe weken intussen voorbij zijn, een taak al gedaan is, of een andere ruil die weken heeft veranderd. `sd_r06_admin_undo_ruil` controleert, rechtstreeks aangeroepen, geen voorbije week of gedane taak.
- **Waar:** `supabase/migration_r06.sql:336,496` (nog niet uitgevoerd, dus dit bestand mag je aanpassen)
- **Tip:** volg de controles van `sd_respond_ruilverzoek` in `supabase/migration_ronde_2.sql`.
- **Klaar als:** zo'n conflict de status `vervallen` geeft, de oude ruil heel blijft, en twee akkoorden tegelijk na elkaar verwerkt worden. Bestaande functies blijven ongewijzigd en de migratie blijft alleen toevoegen.

### 13. Ruil wijzigen op het scherm (D4, D5, middel)
- **Waar:** `public/js/huistaken.js`, `openSwapWizard` en `openApprovedSwapPanel`
- **Klaar als:** bij Wijzigen de huidige taken zichtbaar en uit te vinken zijn, de ontvanger een tekst ziet die voor hem klopt (nu "Je wilt deze ruil terugdraaien"), en een antwoord met status `vervallen` niet "Ruil aangepast" meldt.

### 14. Twee taken of geen taak (D3, laag)
- **Klaar als:** bij twee taken in een week beide knoppen werken (nu dezelfde `id` `ht-my-toggle`), "geen taak" door een ruil ook als zin verschijnt, en "van 7 klaar" het echte aantal taken gebruikt (`huistaken.js`, `macbook.js`).

### 15. "Wie ben je?" (F6, middel)
- **Klaar als:** na 60 seconden zonder aanraking ook een open formulier de gekozen persoon loslaat, zodat de volgende niet onder andermans naam opslaat (`r04-ui.js`, `agenda.js`).

### 16. Verwijderen bij sluiten (H2, middel)
- **Klaar als:** het verzoek bij `pagehide` met `keepalive` gaat, en "Ongedaan maken" verdwijnt zodra het verwijderen verstuurd is (`ds-ui.js`, `api.js`).

### 17. Pop-ups en getypte tekst (B4, middel)
- **Klaar als:** terugkeren naar een open app nieuwe vragen toont, een mislukt antwoord een melding geeft en de vraag laat staan, en een half getypte boodschap niet verdwijnt bij verversen (`vandaag.js`).

### 18. Whiteboard op 1194 breed (Z2, laag)
- **Klaar als:** de vakjes op 1194×834 minstens 56 hoog zijn. Op 1024 breed mag 36.

## Testen na afloop
- `npm test`, en `node --check` op elk bestand in `public/js`.
- In de browser op de mock-server, op 390×844, 1194×834 en 1440×900: loop punt 1 tot en met 11 en 13 tot en met 18 echt door met klikken. Alleen openen en een schermafbeelding maken is niet genoeg.
- Zet per punt in het rapport wat je deed en wat je zag. Schrijf bij punt 12 dat de SQL niet is uitgevoerd.
