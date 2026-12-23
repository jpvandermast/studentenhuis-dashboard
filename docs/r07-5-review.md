# Review ronde 07: wie drinkt mee op een huisavond

## Controle 1 — 23 december 2026
**Oordeel:** goedgekeurd na eigen fix, wacht op preview
**Branch:** r07-huisavond-drinkers · gecontroleerd tot commit `4709768`, fix in `1ac47cd`

### In het kort (voor Josse)
De verdeling klopt tot op de cent en alleen de beheerder kan iets aanpassen. Er zat één fout in: als twee huisgenoten precies tegelijk "Erbij" of "Niet erbij" kozen, kreeg één van hen een foutmelding. Dat is opgelost en er is een test voor. De echte database is bijgewerkt. Er is geen maand afgesloten en er is geen mail of melding verstuurd. De app zelf staat nog niet live: eerst kijk jij naar de preview.

### Eisen
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| A1 | ok | `sd_r07_admin_zet_deelnemer`, databasetest, browser 390 en 1440 | |
| A2 | ok | `sd_r07_drinkers`, databasetest | Zie opmerking 3 |
| A3 | ok | browser: blijft na herladen | |
| A4 | ok | rechten in de echte database nagekeken, databasetest | Huisgenoot heeft geen knop |
| A5 | ok | triggers, databasetest, Beheer (november in de testserver) | |
| A6 | ok | code: geen aanroep van `api/notifications` | |
| B1 | ok | databasetest en 150 willekeurige maanden | |
| B2 | ok | idem | |
| B3 | ok na herstel | databasetest, browser | Zin verbeterd: "minstens één huisgenoot" |
| B4 | ok | lopend overzicht = afsluiting; mailcode gelezen | Geen mail verstuurd |
| B5 | ok | `already_closed` laat een maand staan; echte database heeft 0 afgesloten maanden | December volgt de nieuwe regel |
| C1 | ok | browser 390 en 320 | |
| D1 | ok | code: `sd_add_activiteit_turf` niet veranderd | |
| D2 | ok | code en test | |
| E1 | ok | code en unittest | |

### Gevonden problemen
| # | Ernst | Wat | Waar | Afhandeling |
|---|---|---|---|---|
| 1 | middel | Twee huisgenoten antwoorden tegelijk: "deadlock detected" voor één van hen. Nagespeeld in de testdatabase | `sd_r07_bewaak_drinker`, `sd_r07_admin_zet_deelnemer` (`FOR UPDATE`) | zelf opgelost (`1ac47cd`): `FOR NO KEY UPDATE`, met test `tests/db/r07-tegelijk.sql` |
| 2 | laag | Kromme zin "minstens één iemand" | migratie en testserver | zelf opgelost (`1ac47cd`) |
| 3 | laag | Staat niemand op erbij en zet de beheerder een genodigde op "drinkt niet", dan blijft die keuze staan als diegene later "erbij" kiest | `sd_r07_drinkers` | zo gelaten: het is een bewuste keuze van de beheerder en zichtbaar in de lijst |

### Maandafsluiting
- De drie vervangen functies (`sd_close_month`, `sd_get_jaaroverzicht`, `sd_get_huistaken_state`) waren in de echte database exact gelijk aan de repo (md5). Er is dus niets overschreven dat alleen live stond.
- In `sd_close_month` is alleen de keuze van de deelnemers anders. De rechtencontrole is gelijk; `anon` mag hem niet uitvoeren.
- Oud tegen nieuw, 150 willekeurige maanden in de testdatabase: zonder niet-drinkers precies dezelfde uitkomst. Met niet-drinkers klopt de som en betaalt geen niet-drinker mee.
- `sd_close_month` en `/api/monthly-close` zijn op de echte omgeving niet aangeroepen.

### Controles
- `npm test`: 118/118. Geen bestaande test aangepast. Er is geen build, lint of typecheck.
- `sh tests/db/r07-draaien.sh`: geslaagd, met de extra test. Hier gedraaid op een lokale Postgres 16 in plaats van in Docker (het script zelf is ongewijzigd gebruikt). De echte database is versie 17.
- npm audit: 0 · Geheimen in de diff: geen · Prefix `sd_` en RLS: goed.
- Console: geen fouten, behalve de verwachte 400 als de laatste drinker wordt geweigerd. Geen horizontale scroll.
- De app die nu live staat werkt door met de nieuwe databasevelden (nagespeeld).
- Scope: twee kleine extra's (leesbare foutmelding in donker, titel naast de terugknop). Klein en gemeld in het rapport.

### Klopte het rapport?
Ja, op één punt na: tegelijk antwoorden was niet getest.

### Database
Uitgevoerd op 23 december 2026 als `sd_r07_huisavond_drinkers`. De inhoud is die van `migration_r07.sql`. De drie bestaande functies zijn ter plekke aangepast in plaats van helemaal opnieuw ingevoerd. Een ingebouwde controle vergeleek alle 11 functies met het bestand (md5) en had bij een verschil alles teruggedraaid.

### Live zetten
Niet gemerged, wacht op de preview: https://studentenhuis-dashboard-git-r07-huisavond-drinkers-jpvandermast.vercel.app
Moet live vóór 1 januari 2027, 02:00. De verdeling in de database is al actief, ook als de merge later komt.
