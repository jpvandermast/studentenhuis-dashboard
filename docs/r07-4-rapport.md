# Rapport ronde 07: wie drinkt mee op een huisavond

**Branch:** `r07-huisavond-drinkers` (niet gemerged) · **Gebouwd door:** Claude Code · **Status:** klaar voor controle, eerst preview

**Let op:** `supabase/migration_r07.sql` is nog niet uitgevoerd op de echte database. Zonder die migratie werkt de app zoals nu en zijn de nieuwe onderdelen onzichtbaar. Migratie en merge moeten rond zijn vóór de maandafsluiting van 1 januari 2027 (02:00). Anders wordt december nog volgens de oude regel verdeeld.

## Per eis
| Eis | Status | Waar | Hoe getest |
|---|---|---|---|
| A1 | klaar | `agenda.js` (`openDeelnemersPanel`), `sd_r07_admin_zet_deelnemer` | databasetest, `r07-drinkers.test.js`, browser (voorbije activiteit, iemand met "nee") |
| A2 | klaar | `sd_r07_drinkers`, `getActivityDrinkers` | databasetest, unittest |
| A3 | klaar | tabel `sd_activiteit_niet_drinkers` | browser: blijft na herladen |
| A4 | klaar | `agenda.js`, `macbook.js`, rechtencontrole in de functie | huisgenoot krijgt weigering van de server en ziet geen knop |
| A5 | klaar | `sd_r07_afgesloten_maand`, triggers | databasetest, browser: uitleg en geen knoppen |
| A6 | klaar | weghalen zet het antwoord op "nee", dus geen nieuwe vraag | databasetest |
| B1 | klaar | `sd_r07_drinkers`, `sd_close_month` | databasetest, unittest over 200 bedragen |
| B2 | klaar | idem | databasetest, unittest, browser |
| B3 | klaar | functie en triggers | databasetest, browser: duidelijke weigering |
| B4 | klaar | `sd_close_month`, `sd_get_jaaroverzicht`, `macbook.js`, `jaaroverzicht.js` | lopend overzicht is gelijk aan de afsluiting in de databasetest. De mails lezen dezelfde regels; er is geen mail verstuurd |
| B5 | klaar | `sd_close_month` laat een afgesloten maand staan | databasetest |
| C1 | klaar | `agenda.js` (`renderDeelnemers`) | browser op 390 en 320; huis-iPad zonder eigen deel |
| D1 | klaar, niets veranderd | — | code nagelopen |
| D2 | klaar | `app.js` | test op de tekst |
| E1 | klaar | `vandaag.js`, `vandaag-logica.js` (`getThisWeekEvents`) | unittest op volgorde en aantal, browser |

## Testresultaat
- `npm test`: 118 van 118 groen (was 106). Geen bestaande test aangepast.
- `sh tests/db/r07-draaien.sh`: migratie twee keer achter elkaar in een lege Postgres 16, daarna alle gevallen. Alles goed. Dit is geen kopie van de echte database.
- Browser: telefoon 390×844 en 320×700, Beheer 1440×900 en huis-iPad 1180×820, licht en donker, tegen de testserver. Geen horizontale scroll.
- Console: geen fouten, op één na die erbij hoort. Als de server de laatste drinker weigert, zet de browser zelf een regel "400" in de console.
- Screenshots: `docs/screenshots/r07/`.
- Niet getest: een echte iPhone, de echte database en het echt versturen van de mails.

## Keuzes en aannames
- **Weghalen is "nee".** Haalt de beheerder iemand weg, dan staat diegene op "niet erbij". Zo komt de vraag niet terug als pop-up.
- **Niet uitgenodigd, wel erbij.** De beheerder kan ook iemand toevoegen die niet was uitgenodigd. Haalt de beheerder diegene weer weg, dan vervalt de uitnodiging ook.
- **Laatste drinker.** De beheerder kan de laatste drinker nooit weghalen zolang er bier op staat. Een huisgenoot kan zelf nog wel "niet erbij" kiezen, zolang er iemand overblijft die betaalt.
- **Geen drinkers, geen bier.** Drinkt niemand mee en is er nog niets geturfd, dan mag dat. Bier turven kan dan pas weer als er iemand meedrinkt.
- **Vangnet.** Is er bij het afsluiten toch niemand over, dan betaalt de hele groep. Bier verdwijnt nooit.
- **Avond over de maandgrens.** Zodra een van beide maanden is afgesloten, staat de lijst vast.
- **Eigen antwoord na afsluiten.** Ook huisgenoten kunnen dan niet meer wisselen; de knoppen zijn weg en er staat waarom.
- **Lopend jaaroverzicht.** Ieders deel van de huisactiviteiten zit nu ook in de lopende maand. Een bedrag kan nog veranderen als de lijst verandert.
- **Deze week.** Wat nog onder "Wacht op jou" staat, staat niet dubbel in de lijst. Je eigen taak blijft bovenaan.
- **Beheer.** De lijst staat bovenaan in het paneel, boven titel en datum.

## Kleine fouten die ik onderweg heb opgelost
- Rode foutmeldingen waren in donker niet te lezen (witte letters op lichtroze). Contrast is nu 6,2 in licht en 7,9 in donker.
- In een paneel met terugknop stond de titel te ver naar rechts en werd hij afgekapt.
- Mislukt je antwoord "Erbij" of "Niet erbij", dan springt de knop terug naar wat er echt is opgeslagen.

## Branch met een fix voor Vandaag
Die is er niet. Wel staat op `r06-nieuw-ontwerp` nog één niet-gemergde documentcommit (`94ad50a`). Niet gebruikt.

## Suggesties (niet gebouwd)
- Het turfpaneel toont ook activiteiten van later deze week, terwijl de database die weigert. En tussen 00:00 en 05:00 staat de avond van gisteren er niet bij, terwijl de database dat wel toestaat.

## Volgorde voor livegang
1. `migration_r07.sql` uitvoeren (na `migration_r01.sql` en `migration_fix_close_month_rechten.sql`, die er al in staan).
2. Preview laten zien aan Josse, dan mergen.
3. `sd_close_month` en `/api/monthly-close` niet aanroepen als test.
