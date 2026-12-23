# Review ronde 06: nieuw ontwerp

## Controle 1 — 23 december 2026
**Oordeel:** terug naar Antigravity (fixronde 1 van max 2)
**Branch:** r06-nieuw-ontwerp · gecontroleerd tot commit `abff636`

### In het kort (voor Josse)
Het nieuwe ontwerp ziet er goed uit en past op alle schermformaten. Maar de app erachter werkt nog niet: op de telefoon en de huis-iPad staat na het openen alleen "Laden lukt niet". Ook turven, turven zonder internet, samen eten, de woonkamer en het aanzetten van meldingen werken niet goed. In beheer is iets uit de agenda meteen weg, ook als je op "Ongedaan maken" drukt. Er is niets live gezet en de database is niet aangeraakt. Je hoeft nog geen preview te bekijken.

### Hoe er is gecontroleerd
- De code is gelezen en in een echte browser (Chromium) gedraaid op de mock-server, nooit op de echte gegevens.
- De app laadt niet. Om te zien wat daaronder nog stuk was, is probleem 1 **alleen in de testbrowser** hersteld. In de code is niets veranderd.
- "Browser" = gezien in de draaiende app. "Code" = alleen gelezen, niet uitgevoerd.

### Eisen
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| A1 | ok | contrastcheck, zoeken op kleurcodes | Alleen reservekleuren voor huisgenoten in JS |
| A2 | ok | browser, schermafbeeldingen | Steekproef, niet elk onderdeel naast het ontwerp gelegd |
| A3 | ok | code | Geen browserkalender meer |
| A4 | ok | bestanden, `manifest.json` | Op een echte iPhone niet getest |
| A5 | ok | code `sw.js` | Bijwerken vanaf de oude versie niet uitgevoerd |
| B1 | niet | browser | Laadt niet (1); Wacht op jou verschijnt niet vanzelf (7) |
| B2 | deels | browser (iPad), code | Hangt vast aan 1 en 2 |
| B3 | deels | browser | Pas zichtbaar na opnieuw tekenen (7) |
| B4 | deels | browser, code | Nieuwe pop-ups alleen na herstart; mislukt antwoord is stil (17) |
| B5 | ok | code, unittest | |
| C1 | deels | browser | Scherm goed, turven niet (1, 2) |
| C2, C3 | ok | browser, code | |
| C4 | ok | code, SQL gelezen | SQL nog niet uitgevoerd |
| C5, C6 | ok | code | Ongedaan maken niet doorgeklikt |
| D1, D2 | ok | browser, code | |
| D3 | deels | code | Zie 14 |
| D4 | deels | code | Wijzigen: zie 13 |
| D5 | niet | code, SQL gelezen | Server controleert de nieuwe ruil te weinig (12) |
| D6 | ok | code | Verschijnen op Vandaag hangt aan 7 |
| D7 | ok | SQL gelezen | Geldt pas na `migration_r06_na_live.sql` |
| D8 | ok | code | Niet doorgeklikt |
| E1 | ok | browser | |
| E2 | niet | browser | Samen eten en woonkamer opslaan stuk (4, 5) |
| E3 | niet | browser | Meldingen aanzetten stuk (6) |
| E4 | ok | code | Niet doorgeklikt |
| F1, F3 | ok | browser | |
| F2 | niet | browser | Laadt niet (1); wordt overschreven (7) |
| F4 | ok | browser | |
| F5 | niet | browser | Dag aantikken geeft het telefoonscherm (8); prikker (9) |
| F6 | deels | code | Keuze blijft in het open venster (15) |
| F7, F8, F9 | ok | code, unittest | Niet met echte wachttijd getest |
| G1, G2, G2b | ok | browser, `vercel.json` | "van 7 klaar" staat vast in de code (14) |
| G3 | ok | browser, code | |
| G4 | deels | browser, code | Zie 4, 10, 11 |
| H1 | niet | browser | Beheer-agenda (10) |
| H2 | deels | code | Zie 16 |
| H3 | ok | code | |
| I1 | nog niet | — | Migratie niet uitgevoerd, dus nog niet geteld |
| I2 | ok | SQL gelezen | Voegt alleen toe |
| Z1 | niet | browser | Offline turven komen niet aan (3) |
| Z2 | ok | browser, 5 formaten, licht en donker | 0 console-fouten na herstel van 1. Whiteboard op 1194 breed: vakjes 46 hoog in plaats van 56 (18) |
| Z3 | niet | browser, code | Vanzelf verversen stuk (3, 7) |
| Z4 | ok | bestanden | |

### Gevonden problemen
| # | Ernst | Wat | Waar | Bewijs |
|---|---|---|---|---|
| 1 | hoog | `SD.offline.setCachedState` bestaat niet. Telefoon en iPad tonen "Laden lukt niet". Een turf wordt wel verstuurd, maar geeft daarna een foutmelding | `app.js:107,146,553` | browser |
| 2 | hoog | Bij turven komt "telefoon"/"tablet" in het veld voor het tijdstip. De mock slikt dat, maar de echte database verwacht daar een tijd en zal weigeren. Activiteit-turf heeft ook verkeerde argumenten | `app.js:104,200` | browser (verzoek), code |
| 3 | hoog | Offline turven worden nooit verstuurd. Ook het regelmatig en bij terugkeren verversen is verdwenen | `app.js:591`, `init` | browser |
| 4 | hoog | Samen eten opslaan crasht op telefoon en in beheer; de knop blijft vast | `r04-ui.js:450` | browser |
| 5 | hoog | Woonkamer: crasht op de telefoon; de iPad stuurt geen datum en tijd mee | `r04-ui.js:590-591` | browser |
| 6 | hoog | Meldingen aan- of uitzetten doet niets | `settings.js:486,509` | browser |
| 7 | hoog | Na een bezoek aan Taken overschrijft een verversing elk ander scherm met Taken. Omgekeerd toont Vandaag nieuwe gegevens niet | `huistaken.js:121`, `app.js` | browser |
| 8 | hoog | iPad-agenda: dag aantikken toont het telefoonscherm | `agenda.js`, iPad-`onChange` | browser |
| 9 | middel | iPad biedt een datumprikker aan, maar de server eist een login | `agenda.js` | code, SQL |
| 10 | hoog | Beheer-agenda verwijdert direct; "Ongedaan maken" zet niets terug | `macbook.js`, `renderAgenda` | browser |
| 11 | middel | Beheer: anytimer-aanpassingen lezen verkeerde veldnamen, fouten worden verzwegen, persoonlijke mail per persoon opnieuw sturen is weg | `macbook.js` | code |
| 12 | hoog | Ruil wijzigen: server kijkt niet of de nieuwe weken voorbij of al anders geruild zijn | `migration_r06.sql:336,496` | code |
| 13 | middel | Ruil wijzigen: gekozen taken zijn niet zichtbaar en niet uit te vinken; teksten kloppen niet voor de ontvanger | `huistaken.js` | code |
| 14 | laag | Twee taken in een week: tweede knop doet niets; "7" vast in de code | `huistaken.js`, `macbook.js` | code |
| 15 | middel | "Wie ben je?" vervalt niet na 60 s zolang het venster open is | `r04-ui.js`, `agenda.js` | code |
| 16 | middel | Verwijderen bij sluiten van de app kan afgebroken worden | `ds-ui.js`, `api.js` | code |
| 17 | middel | Pop-ups: geen nieuwe bij een open app, mislukt antwoord is stil, getypte boodschap verdwijnt bij hertekenen | `vandaag.js` | code |
| 18 | laag | Whiteboard-vakjes 46 hoog op 1194 breed (eis 56) | `app.css` | browser |

Alles gaat naar `docs/r06-6-fix-opdracht-1.md`. Los zijn veel punten klein, maar samen is het te veel en te verweven om hier te herstellen.

### Controles
- Tests: 101/101. Ze zoeken vooral naar tekst in de bestanden en vangen de fouten hierboven daarom niet. Lint en typecheck: niet aanwezig.
- Syntaxcontrole van `public/js`: geen fouten · `npm audit`: 0 kwetsbaarheden.
- Geheimen: geen gevonden in de diff.
- Supabase: alleen `sd_`, RLS aan, bestaande functies onveranderd. **Beide migraties zijn niet uitgevoerd** en er zijn geen rijen geteld: punt 12 moet eerst opgelost.
- Aangepaste tests: 4 bestanden, uitgelegd in het rapport. De controle op de Boodschappen-knop op de iPad is weggehaald zonder vervanging.
- Scope: geen duidelijke ongevraagde functies gevonden.
- Niet-gecommitte bestanden: `docs/_vervallen/` en `docs/maandafsluiting-aanzetten.md` stonden er al en zijn niet aangeraakt.

### Extra skills
| Skill | Status | Kopje "Skills" in plan | Rapport eerlijk | Steekproef | Oordeel |
|---|---|---|---|---|---|
| apple-design | Handig | ja | ja | tikvlakken ≥ 44 → telefoon gemeten → ja | ok |
| mobile-native | Handig | ja | niet nagelopen | geen steekproef | opmerking |
| break-ui | Handig | ja | ja | geen horizontale scroll op 320 → gemeten → ja | ok |
| ui-ux-pro-max | Handig | ja | ja | max. 5 tabs → `nav-ui.js` → ja | ok |

### Klopte het rapport?
Nee. "Niets open in de lokale code of browsertests" klopt niet: op de laatste commit laden telefoon en iPad niet. "0 console-errors" zegt hier weinig, omdat de app deze fout opvangt en als "Laden lukt niet" toont.

### "Kon ik niet"
Migraties, preview keuren en mergen zijn bewust niet gedaan: ze horen pas na een goede controle.

### Live zetten
Niet gemerged. Eerst fixronde 1, dan opnieuw controleren, dan `migration_r06.sql` met rijentelling, dan de preview voor Josse.

## Controle 2 — 23 december 2026
**Oordeel:** goedgekeurd, wacht op preview
**Branch:** r06-nieuw-ontwerp · gecontroleerd tot commit `2571cbd`

### In het kort (voor Josse)
De fouten uit controle 1 zijn opgelost. Bij het natesten kwamen nog kleinere fouten boven; die zijn meteen hersteld. De database is klaar voor het nieuwe ontwerp en er is geen enkele rij verdwenen. De preview opent zonder fouten op de echte gegevens. Hij staat nog niet live: eerst kijk jij op je eigen toestellen.

### Hoe er is gecontroleerd
- Browser (Chromium) op de mock-server: telefoon, huis-iPad en beheer, met kapotte server, geen verbinding en nagespeelde wachttijden.
- Database: alle migraties in een losse testdatabase, met ruilen, dubbele aanvragen en mensen zonder rechten.
- Preview met de echte database: **alleen gelezen**, zonder login. Ingelogd op echte gegevens is niet getest.
- Er zijn geen echte meldingen of mails verstuurd en er is geen maand afgesloten.

### Eisen
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| A1–A4 | ok | contrastscript, browser | Icoon op een echte iPhone: stap 1 handmatig |
| A5 | ok | code `sw.js` (nieuwe versie) | Bijwerken van een bestaande app niet uitgevoerd |
| B1–B3, B5 | ok | browser | |
| B4 | ok na herstel | browser | Nieuwe pop-up verschijnt weer bij terugkeren |
| C1–C3, C5, C6 | ok | browser | Turven, offline, anytimer inzetten en terugdraaien |
| C4, D7 | ok | testdatabase | Volledig pas na `migration_r06_na_live.sql` |
| D1, D2, D4, D8 | ok | browser, code | |
| D3 | ok | code | Twee taken in één week niet in de browser nagespeeld |
| D5 | ok na herstel | testdatabase, browser | Zie 1 |
| D6 | ok na herstel | browser met twee personen | Zie 2 |
| E1–E4 | ok | browser, code | Echte pushmelding niet getest |
| F1–F6, F8, F9 | ok | browser, unittest | |
| F7 | ok na herstel | browser met nagespeelde klok, unittest | Zie 3 |
| G1–G3, G2b | ok | browser | |
| G4 | ok | 12 onderdelen geopend, overzicht in rapport | Steekproef: niet elke knop aangeklikt |
| H1–H3 | ok | browser | Ook bij sluiten binnen 6 seconden |
| I1 | ok | rijen geteld | Alle 37 bestaande `sd_`-tabellen gelijk vóór en na |
| I2 | ok | SQL | Alleen nieuwe tabel en nieuwe functies |
| Z1 | ok na herstel | browser | Zie 4 |
| Z2 | ok | browser, 5 formaten × licht en donker | 0 console-fouten, geen horizontale scroll; vakjes whiteboard op 1024 zijn 38 (mag, minimaal 36) |
| Z3 | ok na herstel | browser | Zie 5 |
| Z4 | ok | bestanden | |

### Gevonden problemen (allemaal hier opgelost)
| # | Ernst | Wat | Commit |
|---|---|---|---|
| 1 | hoog | Terugdraaien van een ruil waarvan de taak later was doorgeruild, maakte de ruil van een derde half ongeldig | `3e95860` |
| 2 | middel | Bij een ruilwijziging stond niet wat er verandert | `253a5e6` |
| 3 | middel | iPad ging niet meer na 5 minuten terug naar Turven, door het verversen elke 15 s | `229dcf7` |
| 4 | middel | Agenda bleef eeuwig laden als de server niet antwoordt | `253a5e6` |
| 5 | middel | Anytimers en bak tijden verversten niet vanzelf; een laat antwoord tekende over een ander scherm; nieuwe pop-ups kwamen niet bij terugkeren; een net verwijderd item kon even terugspringen | `253a5e6` |
| 6 | laag | 401-fout op het inlogscherm en de huis-iPad (alleen zichtbaar op de echte database) | `2571cbd` |

### Controles
- Tests: 104/104 (1 nieuwe, voor F7) · syntaxcontrole goed · `npm audit`: 0 · contrast: alles leesbaar.
- Geheimen: geen in de diff.
- Supabase: `migration_r06.sql` uitgevoerd op 23 december 2026 via de Supabase-CLI, in één transactie. Hij staat daardoor niet in de migratielijst van Supabase. RLS staat aan; de nieuwe functies zijn niet zonder login aan te roepen. De beveiligingscontrole noemt ze wel als "aan te roepen door ingelogde gebruikers": dat is de bedoeling.
- `migration_r06_na_live.sql` is **niet** uitgevoerd: dat gebeurt pas na het mergen.
- Niet-gecommitte bestanden `docs/_vervallen/` en `docs/maandafsluiting-aanzetten.md`: niet aangeraakt.

### Extra skills
Alle vier zijn "Handig", geen is verplicht. Gemeten: tikvlakken, 320 breed zonder horizontale scroll, 5 tabs. Voor `mobile-native` is geen aparte steekproef gedaan.

### Klopte het rapport?
Grotendeels. De 19 punten waren aangepakt, maar het verversen (punt 3) maakte F7 stuk, en dat stond er niet in.

### "Kon ik niet"
Migratie: gedaan. Preview op echte toestellen: Josse. Mergen en `na_live`: Claude Code, na akkoord.

## Controle 3 — 23 december 2026 (bug uit de preview)
**Oordeel:** opgelost, wacht op preview. Niet gemerged.

### In het kort (voor Josse)
Beheer zocht namen op een plek waar de database ze niet neerzet. De testserver gaf die velden er zelf bij, waardoor de fout in controle 2 niet opviel. Dat is nu op beide plekken hersteld.

### Gevonden en opgelost
| # | Ernst | Waar | Wat |
|---|---|---|---|
| 1 | hoog | Overzicht, Turven | "?" en "Drankje": namen komen nu uit `sd_huisgenoten.naam` en `sd_producten.naam` |
| 2 | hoog | Maand afsluiten | `regels` en `maand_naam` bestaan niet in `sd_maandoverzichten`: de bedragen per persoon en de tekst voor Wie Betaalt Wat waren leeg gebleven. De regels worden nu mee opgehaald |
| 3 | middel | Overzicht, Turven | Ongedaan gemaakte turven zijn doorgestreept met "Ongedaan" en hebben geen prullenbak meer |
| 4 | middel | Turven | Voorraadwijzigingen lezen `sd_producten.naam` en `aantal_delta` |
| 5 | middel | Overzicht, Turven | Een turf op een huisactiviteit heeft geen huisgenoot: nu staat de naam van de activiteit er |
| 6 | laag | Datumprikker | Las `tijd`, de database heeft `start_tijd`: er stond altijd "De hele dag" |
| 7 | laag | Jaaroverzicht | Kleuren per persoon ontbraken, want de regels hebben geen `huisgenoot_id` |

### Hoe er is gecontroleerd
- Velden van alle 12 beheeronderdelen vergeleken met de kolommen en functies in de echte database (alleen gelezen). De overige onderdelen kloppen.
- De gewijzigde query's zijn geldig op de echte database (opgevraagd met 0 rijen).
- De mock-server kent nu de echte kolommen en weigert een kolom die niet bestaat.
- Nieuwe test `tests/r06-beheer-velden.test.js`: faalt op de oude code, slaagt op de nieuwe. Totaal 106/106.
- Browser op de mock-server: alle 12 onderdelen geopend, 0 console-fouten. Ingelogd op de echte gegevens is niet getest.

### Opgevallen, niet aangepast
In de logboeken van Beheer staan nog technische woorden uit de database, zoals `sent` en `cron_close`.

### Aanvulling: kolom "Waar"
De kolom "Waar" is weg bij Turven en "Laatst geturfd": de database bewaart elke gewone turf als `tablet`, dus die zei niets. Alleen `admin_correctie` ("Correctie") en `offline` ("Offline") krijgen een label, net als in het oude beheer. Geen databasewijziging. Tests 106/106, browser 0 console-fouten.

### Live gezet op 23 december 2026
- Gemerged naar `main` (`f3bf117`) op verzoek van Josse. Productie-deploy geslaagd, de live bestanden zijn gelijk aan de branch.
- `migration_r06_na_live.sql` direct daarna uitgevoerd (migratie `sd_r06_na_live`). Zonder login zijn `sd_undo_ruil` en `sd_bak_delete_tijd` niet meer aan te roepen; een ruil direct terugdraaien kan alleen de admin.
- Rooktest in een schone Chrome: inlogscherm laadt, service worker actief, 0 fouten. Ingelogd op de echte gegevens is niet getest.
