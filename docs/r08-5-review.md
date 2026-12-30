# Review ronde 08: vuilnis twee keer, prijs met ingangsdatum en anytimers in huis

## Controle 1 — 30 december 2026
**Oordeel:** goedgekeurd na eigen fixes
**Branch:** r08-vuilnis-prijs-anytimers · gecontroleerd tot commit a1f2ee2, met fixes tot 69472bd

### In het kort (voor Josse)
De ronde is goed gebouwd. Alle onderdelen werken in de testversie en het ziet eruit als het goedgekeurde ontwerp. Ik vond één echte fout: na "Ongedaan maken" van een prijs kon een biertje van een telefoon die even geen internet had de verkeerde prijs houden. Dat is opgelost, samen met twee kleinere punten. Alleen de balk onderaan moet je zelf op je iPhone bekijken.

### Eisen
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| A1–A4 | ok | `r06-logica.js` (`buildWeekTaskStatusRows`), databasetest, browser telefoon/iPad/Beheer | Alle schermen gebruiken dezelfde rekenfunctie. Twee taken bij één persoon: unit- en databasetest |
| A5 | ok | `cron.js`, crontest met 2 taken | |
| B1–B4, B6 | ok | browser op 30 en 31 december (gesimuleerd), databasetest | |
| B5 | ok | browser op zaterdag 2 en maandag 4 januari (gesimuleerd) | Kon met de oude mock-server niet in beeld komen, zie probleem 3 |
| C1–C4 | ok | crontest met `dry_run` | |
| C5 | ok | `dedup_key` per persoon en week, code en bestaande test | De nieuwe crontest draait met `dry_run` en bewijst de dubbele run niet zelf |
| C6 | ok | verzoek in de browser bekeken: "vuilnis van vrijdag", naar de checker van die week | |
| D1–D7, D9 | ok | databasetest, browser 1440 | |
| D8 | deels → zelf opgelost | commit dbfdbfc | zie probleem 1 |
| E1–E4 | ok | browser 390 en 320: 11 namen heel, geen zijwaarts scrollen, geen knoppen in het bord | |
| E5 | ok | code | |
| F1 | kan niet testen op iPhone | browser 390 en 320: balk op elke tab en na scrollen op dezelfde hoogte | Josse kijkt op zijn iPhone |
| F2 | ok | rapport | Uitleg is aannemelijk, maar pas bewezen op een echte iPhone |
| G1 | ok | `DESIGN.md`, geen kleurcodes in de diff van `public/js` en `app.css` | |

### Gevonden problemen
| # | Ernst | Wat | Waar | Afhandeling |
|---|---|---|---|---|
| 1 | middel | Een offline turf die tussen opslaan en ongedaan maken binnenkwam, hield de teruggedraaide prijs. Eerst bewezen met een test | `migration_r08.sql`, `sd_r08_wijzig_prijs` en `sd_r08_undo_prijswijziging` | zelf opgelost (dbfdbfc) |
| 2 | middel | De cron slikte leesfouten van de startweek en van de overdrachten van vorige week in. Dan kon een herinnering naar de verkeerde persoon gaan. Ook stond er testtekst ("Onverwachte fetch") in de productiecode om oude tests groen te houden | `api/notifications/cron.js` | zelf opgelost (c81dce9) |
| 3 | laag | De mock-server schoof op zaterdag niet door naar de nieuwe taakweek | `tests/mock/server.js` | zelf opgelost (69472bd) |
| 4 | laag | `getStatusRow` en `isDoneStatus` worden niet meer gebruikt. `canRequestRuilAanpassing` wordt door geen scherm aangeroepen (ook vóór deze ronde niet); de server weigert wel goed | `huistaken.js`, `r06-logica.js` | laten staan |

### Controles
- Build: n.v.t. · Lint en typecheck: niet aanwezig · Tests: 123/123 · Databasetest in Docker: alles geslaagd · npm audit: 0
- Geheimen: geen (alleen de openbare anon-sleutel in `config.js`)
- Supabase: alleen `sd_`, RLS aan op beide nieuwe tabellen, additief. De tien functies waar de migratie op bouwt waren op productie gelijk aan de repo
- Console-errors: 0
- Scope: niets gebouwd dat niet gevraagd was
- Aangepaste tests: de bouwer paste geen oude tests aan. Ik gaf drie oude cron-tests een antwoord voor de nieuwe tabel ("bestaat nog niet"); geen verwachting veranderd

### Klopte het rapport?
Grotendeels. "Geen afwijkingen van het plan" klopte niet voor de cron: het plan zei stoppen bij elke andere fout. B5 stond op gedaan, maar was niet in beeld getest.

### Live zetten
Op 30 december 2026 om 18:17 is `migration_r08.sql` uitgevoerd op productie, direct gevolgd door de merge (commit `4b75ded`). Live op https://studentenhuis-dashboard.vercel.app.

- Database: startweek 28 december. De 6 al gedane taken staan nog op gedaan, vuilnis telt als maandagbeurt en vrijdag staat open. Alle turven hebben dezelfde prijs als ervoor.
- Live-site: 5 van 7 klaar, vuilnis op "1 van 2", geen console-errors en geen serverfouten.
- Niet op de live-site getest: ingelogd afvinken en een prijs opslaan. Dat zou echte gegevens veranderen of een melding sturen.
