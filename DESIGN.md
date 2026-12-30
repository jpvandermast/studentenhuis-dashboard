# Designsysteem van Huize Simba

*Bouwt voort op het algemene designsysteem, versie 1.0. Dat staat in `04 Apps/Designsysteem/`. Bij verschil gaat dit bestand voor.*

- **Bijgewerkt:** 29 december 2026
- **Goedgekeurd ontwerp:** `docs/ontwerp/r06-ontwerp.html` (openen in een browser, alles is klikbaar). Goedgekeurd op 23 december 2026, voor telefoon, huis-iPad en MacBook
- **Aanvulling ronde 08:** `docs/ontwerp/r08-ontwerp.html`, goedgekeurd op 29 december 2026. Alleen voor vuilnis, losse taken, anytimers in huis en de prijs met ingangsdatum
- **Stand in de app:** ronde 06 en ronde 07 staan live. Ronde 08 (vuilnis twee keer, losse taken, prijs met ingangsdatum, anytimers in huis en vaste onderste balk) staat gebouwd op branch `r08-vuilnis-prijs-anytimers`.

## Gevoel
Rustig en functioneel. Geen grappen in de app. Het speelse zit in het icoon.

## Kleuren
Alle waarden staan in `docs/ontwerp/thema.css`. Helder oranje met donkere letters.
| Naam | Licht | Donker | Waarvoor |
|---|---|---|---|
| Oranje, accent | `#f68b1f`, letters `#2a1300` | `#f9953a` | Hoofdknop, plusje, gekozen drank, teller bij het belletje |
| Oranje als tekst | `#a04100` | `#ffb068` | Actieve tab, zachte knop |
| Petrol | `#0d5c68` | `#86d3dd` | Wat je samen doet |
| Geel | `#6b4e00` op `#fbe7a1` | `#ffe48a` op `#574408` | Misschien, nog open |

## App-icoon
Een eigen getekende leeuw: donkerbruine manen, crème gezicht, oranje achtergrond. Bron: `docs/ontwerp/icoon.svg`, met PNG's van 512, 192 en 180 ernaast. Vierkant zonder ronde hoeken, want de telefoon rondt zelf af.

## Iconen en soorten
Phosphor, gevuld in een gekleurd vlak. Goedgekeurd.
| Soort | Icoon | Kleur |
|---|---|---|
| Turven | `BeerStein`, `PintGlass` (fris), `BeerBottle` (fles) | oranje |
| Taken, per taak | `Oven`, `Couch`, `Toilet`, `Bathtub`, `Door`, `Trash`, `ClipboardText` (checker) | oranje |
| Vrije week | `Umbrella` | grijs |
| Ruilen | `ArrowsLeftRight` | oranje |
| Boodschappen | `Basket` | oranje |
| Samen eten, huisactiviteit, woonkamer, datumprikker | `CookingPot`, `Confetti`, `Couch`, `CalendarDots` | petrol |
| Verjaardag | `Cake` | geel |

Een persoon is een rondje met de eerste letter, in zijn eigen kleur. Die kleur komt verder nergens terug.

## Menu en schermen
Tabs: Vandaag, Turven, Taken, Agenda, Meer. Meer vervangt het tandwiel.
- **Vandaag:** turven bovenaan op een vaste plek, daaronder Wacht op jou, Deze week en Boodschappen. Rechtsboven het belletje. Goedgekeurd.
- **Turven:** schakelaar Turven / Bak tijden / Anytimers. Goedgekeurd.
  - Turven: drankjes, jouw kaart, voor een ander, en onderaan activiteit en jaaroverzicht. Staat voorraad aan, dan komt die onder "Van het huis".
  - Bak tijden: per drank het podium en daaronder de rest op volgorde, jij in oranje. Alleen wie een tijd heeft staat erin. Daaronder Laatste records (alle dranken) en Jouw tijden (de gekozen drank). Een tik op een naam toont al zijn tijden.
  - Anytimers: Van jou, Op jou, de knop "Anytimers in huis", Laatst ingezet (de 3 nieuwste). De knop opent het hele bord in een paneel, alleen om te bekijken, met de namen boven de kolommen rechtop. Inzetten is meteen klaar, je bevestigt niets meer. Ongedaan maken kan direct via de melding, en later door in Laatst ingezet op de naam te tikken.
- **Taken:** schakelaar Mijn taak / Rooster / Ruilen. Goedgekeurd.
  - Mijn taak en Rooster hebben allebei de knop "Komende 3 maanden" (13 weken), met de schakelaar Van mij / Iedereen. Op elke taak kun je tikken voor de uitleg.
  - Ruilen is één paneel in plaats van vier stappen. Twee taken of geen taak in een week mag gewoon: dat staat er als rustige zin, zonder waarschuwingskleur.
  - Een ruil die nog moet komen staat onder Geruild. Een tik geeft Wijzigen en Terugdraaien. De ander moet akkoord geven, tot dan blijft de ruil staan. Je komt er ook via de taak in het rooster.
  - Elke taak heeft een eigen status. Vuilnis heeft twee regels, Maandag en Vrijdag, elk met een eigen knop, en als status Nog open, 1 van 2 of Gedaan.
  - Op zaterdag en zondag staat de vrijdagbeurt nog onder "Vorige week", boven de nieuwe taak.
  - De checker krijgt een eigen regel onder Mijn taak.
- **Agenda:** schakelaar Lijst / Maand / Prikkers, plusje voor activiteit, samen eten, woonkamer en datumprikker. De lijst loopt een maand vooruit, met "Nog een maand".
- **Meer:** Van het huis, Deze app, Account, Beheer.
- **Inloggen:** namen in twee kolommen, daarna het wachtwoord.

## Patronen uit het algemene systeem
- Podium en rij met dranken: bij Bak tijden, in oranje, petrol en geel.
- Lijst van een maand vooruit vanaf vandaag: bij Agenda.
- Bewust niet: rij met datums en het eerstvolgende groot. Dat staat al op Vandaag.

## Alleen in deze app
- **Ja / Misschien / Nee:** de gewone schakelaar met drie delen. Misschien is geel.
- **Pop-up bij openen:** een nieuwe activiteit of samen eten verschijnt één keer als paneel over Vandaag, één voor één. Antwoord je, dan komt de volgende. Bij "Later" of sluiten blijft de vraag staan onder Wacht op jou. Wie nog geen verjaardag heeft ingevuld krijgt die vraag eerst, zoals nu.
- **Leeg, laden, mislukt, geen internet:** staan in het ontwerp, bovenaan te kiezen bij Toestand. Zonder internet kun je alleen turven.

## Regels en gegevens
- **Alle bestaande gegevens blijven staan:** turven, bedragen, bak tijden, anytimers, taken, ruilen, agenda, boodschappen, verjaardagen, accounts en instellingen. Het ontwerp verandert alleen hoe het eruitziet. Database-wijzigingen zijn alleen toevoegingen.
- Anytimers die nu op "ingezet" of "afgerond" staan blijven bewaard en tellen allebei als ingezet.
- **Een bak tijd verwijderen** mag alleen de persoon van wie de tijd is, of de admin. Dat is anders dan nu: nu mag degene die hem invoerde het. Direct na het invoeren kan het nog wel via "Ongedaan maken".
- **Een ruil terugdraaien** gaat nu direct en zonder controle wie het vraagt (`sd_undo_ruil`). Dat moet: alleen de twee ruilers of de admin, met akkoord van de ander. De admin kan het direct.

## Afwijkingen van de algemene regels
| Regel | Hier anders | Waarom |
|---|---|---|
| 6 seconden "Ongedaan maken" | Bij turven blijft de knop 10 minuten staan | Zo werkt de app nu, en een verkeerde turf kost geld |
| Tandwiel rechtsboven | Instellingen staan onder Meer | Er is al een tab Meer |

## Andere schermen (laptop, tablet)
Volgt "Grotere schermen" uit de algemene regels. Hieronder alleen wat eigen is aan deze app.

### Huis-iPad
Goedgekeurd op 23 december 2026. Hangt liggend aan de muur in de woonkamer, altijd aan, gedeeld.
- **Menu:** Turven, Bak tijden, Anytimers, Taken, Agenda, Meer.
- **Turven is het beginscherm:** een tik op een naamkaart is +1. Rechts de klok, vandaag, boodschappen en het maandtotaal. "Ongedaan maken" staat 10 minuten onder de klok.
- **Anytimers:** het whiteboard. Kolom is van wie, rij is op wie. Een tik op een vakje is inzetten of er een bij.
- **Taken:** acht kaarten. Een tik toont de uitleg en "Ik ben <naam>, taak afvinken". Vuilnis heeft daar twee regels. In het weekend staat de open vrijdagbeurt als regel boven de kaarten.
- **Agenda:** een grote maand met de titels in de dag. Antwoorden op vragen en prikkers doe je op je telefoon.
- **Wie ben je?** bij toevoegen aan de agenda en boodschappen.
- **'s Avonds donker** van 20:00 tot 08:00, uit te zetten onder Meer.

### MacBook, voor beheer
Goedgekeurd op 23 december 2026.
- **Menu:** Overzicht. Huis: Huisgenoten, Boodschappen. Turven: Turven, Drankjes, Maand afsluiten, Anytimers, Bak tijden. Planning: Taken, Agenda. App: Meldingen, Instellingen. Ruilen zit nu bij Taken.
- **Overzicht:** eerst wat er te doen is (geen account, maand afsluiten, verjaardag mist), dan taken, het maandtotaal, laatst geturfd en wat eraan komt.
- **Prijs van een drankje:** onder de prijs staat altijd "Geldt vanaf", met daaronder in een grijs vlak wat er verandert.
- **Weghalen** kan direct met het prullenbakje, met "Ongedaan maken". Vooraf vragen alleen bij: maand afsluiten, wachtwoord terugzetten en account maken.
- **Blijft ook bestaan, in het zijpaneel:** volgorde van huisgenoten en drankjes, verwijderde tijden en verborgen dranken herstellen, voorraad tellen, en de logboeken van mail en maandafsluiting.

## Zo zit het in de code
*Bijgewerkt door de bouwer (ronde 07, branch `r07-huisavond-drinkers`).*
- **Kleuren & tokens:** `public/css/thema.css` (kopie van `docs/ontwerp/thema.css`), `public/css/basis.css` (kopie van `../../Designsysteem/basis.css`), `public/css/app.css` (app-specifieke opmaak voor telefoon, huis-iPad en MacBook, zonder losse kleurcodes). De oude `public/css/style.css` en `public/fonts/` zijn verwijderd.
- **Icoon & manifest:** `public/icons/icon.svg`, `icon-180.png`, `icon-192.png`, `icon-512.png`, `public/manifest.json` en `theme-color` in `public/index.html`.
- **Phosphor-iconen & bouwstenen:** `public/js/ds-icons.js` (58 iconen in de app zelf), `public/js/ds-ui.js` (unified paneel voor bottom sheet / gecentreerd venster / 400px zijpaneel, eigen kalender, scroll-snap tijdwiel met behoud van bijv. `20:03`, verjaardagswiel, 6s uitgesteld "Ongedaan maken" + flush bij sluiten, bevestiging voor onomkeerbaar, laad/leeg/fout/offline).
- **Pure logica r06:** `public/js/r06-logica.js` (pop-upwachtrij B4/B5, bak-tijd verwijderrechten C4, laatst ingezet max 3 C6, ruil-aanpassingen D5/D7, iPad identiteit 60s F6, inactiviteit 5m/10m F7, iPad auto-donker 20:00–08:00 NL F8, uitgestelde actie-wachtrij H2).
- **Telefoon:** `public/js/nav-ui.js` (5 tabs), `public/js/vandaag.js`, `public/js/app.js` (Turven-schakelaar), `public/js/bak-tijden.js`, `public/js/anytimers.js`, `public/js/huistaken.js`, `public/js/agenda.js`, `public/js/datumprikker.js`, `public/js/r04-ui.js`, `public/js/r05-ui.js`, `public/js/settings.js` (Meer & inlogscherm).
- **Huis-iPad:** gedeelde modules in `mode: 'ipad'`, balk links (`IPAD_RAIL_ITEMS` in `public/js/app.js`), `public/js/clock-wakelock.js` (klok & service-worker update A5), auto-donker en 10m admin-timer in `public/js/settings.js`.
- **MacBook beheer:** `public/js/macbook.js` (12 onderdelen in 5 groepen, `.ds-table` + 400px zijpaneel, volledige G4-pariteit). `public/js/admin.js` is nu een dunne brug naar `macbook.js`.
- **Service worker:** `public/sw.js` (`huize-simba-v12`, nieuwe CSS/JS/iconen; reload één keer bij `controllerchange`).
- **Database-migraties:** `supabase/migration_r06.sql` (alleen toevoegingen: `sd_ruil_aanpassingen` + `sd_r06_*`, vóór keuren preview) en `supabase/migration_r06_na_live.sql` (oude rechten C4/D7 dichtzetten, pas na mergen).
- **Wie drinkt mee (ronde 07):** `public/js/agenda.js` (`renderDeelnemers` voor de lijst, `openDeelnemersPanel` voor de beheerder; Beheer gebruikt dezelfde), `.ds-choice.klein` in `app.css` voor Ja / Nee achter een naam, en `supabase/migration_r07.sql`. Eén databasefunctie (`sd_r07_drinkers`) bepaalt wie meebetaalt.
- **Deze week (ronde 07):** `getThisWeekEvents` in `public/js/vandaag-logica.js`, met dezelfde rijen als de Agenda.
- **Vuilnis twee keer, losse taken, prijs met ingangsdatum, anytimers in huis en onderste balk (ronde 08):** `supabase/migration_r08.sql` (`sd_taak_beurt_statussen`, `sd_prijswijzigingen`, `sd_r08_*`), gedeelde beurt- en statuslogica in `public/js/rooster-engine.js` en `public/js/r06-logica.js` (`buildWeekTaskStatusRows`), schermen in `huistaken.js`, `vandaag.js`, `anytimers.js` (`.wiewie`), `macbook.js` (`.prijsgevolg`, kalender `maxIso` in `ds-ui.js`), `api/notifications/cron.js` (`zaterdag_vuilnis`, gegroepeerde ma/di-meldingen), en vaste telefoon-onderbalk zonder `position: fixed` in `public/css/app.css` (alleen `html:not(.ds-wall):not(.ds-desk)`).
- **Tests & screenshots:** `tests/r06-logica.test.js`, `tests/r06-sql-migratie.test.js`, `tests/r08-logica-en-cron.test.js`, `tests/db/r08-draaien.sh`, mock-server `tests/mock/server.js`, screenshots in `docs/screenshots/r06/`, `docs/screenshots/r07/` en `docs/screenshots/r08/`.

## Keuzes
| Datum | Keuze van Josse | Waarom |
|---|---|---|
| 22-12-2026 | Warm oranje | Uit drie opties; diepgroenblauw was de aanrader |
| 22-12-2026 | Turven altijd bovenaan op Vandaag | Vaste plek |
| 22-12-2026 | Samen eten met drie delen | Alleen voor Huize Simba |
| 22-12-2026 | Eigen kleur alleen in het rondje | De rest blijft rustig |
| 22-12-2026 | Vandaag goedgekeurd | Hij vindt het duidelijk beter dan het huidige scherm |
| 22-12-2026 | Helder oranje, niet diep oranje | Advies van Claude: diep lijkt op de kleur van nu en op het rood van Nee |
| 22-12-2026 | Geen grap bij verjaardagen | Weg op verzoek |
| 22-12-2026 | 10 minuten ongedaan maken bij turven | Alleen voor Huize Simba, niet voor alle apps |
| 22-12-2026 | Nieuwe voorstellen voor het app-icoon | Volgt later |
| 22-12-2026 | Verder zo veel mogelijk het designsysteem volgen | Geen extra wensen voor Vandaag |
| 22-12-2026 | Turven en Taken goedgekeurd | Met de opmerkingen hieronder |
| 22-12-2026 | Podium en dranken zoals bij Remontada, in eigen kleuren | Hij vindt het goed zo |
| 22-12-2026 | Bak tijden toont per drank de tijd van iedereen | Hij miste de rest |
| 22-12-2026 | Lijst met ingezette anytimers kort houden | Anders wordt hij enorm |
| 22-12-2026 | Knop "Komende 3 maanden" bij Mijn taak en Rooster, elke taak aan te tikken | Vooruit kunnen kijken |
| 22-12-2026 | Knop "Alle taakbeschrijvingen" vervalt | Je kunt op elke taak tikken |
| 22-12-2026 | Twee taken of geen taak in een week is normaal | Bijvoorbeeld rond een vakantie |
| 22-12-2026 | Agenda en Meer goedgekeurd, "Prikkers" als naam in de schakelaar | |
| 22-12-2026 | Jouw tijden per drank onder Laatste records | |
| 22-12-2026 | Wie geen bak tijd heeft staat niet in de lijst | |
| 22-12-2026 | Knop "Gedronken" weg, alleen de 3 laatst ingezette anytimers | Niet nog een keer bevestigen |
| 22-12-2026 | Een anytimer verloopt nooit | Je kunt er niet onderuit komen |
| 22-12-2026 | Een ingezette anytimer kan ongedaan gemaakt worden | |
| 22-12-2026 | Een bak tijd die een ander invoerde: alleen de persoon zelf of de admin haalt hem weg | |
| 22-12-2026 | Een ruil kan gewijzigd en teruggedraaid worden | |
| 22-12-2026 | Oude gegevens blijven | |
| 22-12-2026 | Pop-up bij een nieuwe activiteit, één keer per vraag | Hij vindt het goed zo |
| 22-12-2026 | De huis-iPad hangt liggend aan de muur in de woonkamer | |
| 23-12-2026 | Huis-iPad goedgekeurd | |
| 23-12-2026 | Huis-iPad 's avonds vanzelf donker | Een licht scherm aan de muur is dan fel |
| 23-12-2026 | Regels voor iPad en laptop gelden voor alle apps | Meteen vastgelegd in het algemene systeem |
| 23-12-2026 | MacBook goedgekeurd | |
| 23-12-2026 | App-icoon: de leeuw | Uit drie voorstellen: HS, leeuw en huisje |
| 23-12-2026 | Alles in één keer bouwen, eerst een preview | Het huis gebruikt de app elke dag |
| 29-12-2026 | Vuilnis twee keer afvinken: maandag vanaf zondag, vrijdag van donderdag t/m zondag | Het vuilnis gaat ook echt twee keer weg |
| 29-12-2026 | Hele anytimer-bord achter een knop, alleen om te bekijken | Het hoeft niet standaard in beeld |
| 29-12-2026 | Prijs geldt vanaf vandaag of een eerdere dag, niet in de toekomst | Eenvoudiger |
