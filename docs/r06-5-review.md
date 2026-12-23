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
