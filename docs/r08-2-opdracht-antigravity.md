# Opdracht voor Antigravity: ronde 08, vuilnis twee keer, prijs met ingangsdatum en anytimers in huis

Jij maakt het plan, bepaalt de techniek en bouwt het. Ik heb beschreven wát ik wil. Hoe het eruitziet ligt vast in het goedgekeurde ontwerp en `DESIGN.md`: volg die en ontwerp zelf geen schermen. Leg je keuzes kort uit in gewoon Nederlands; ik ben geen ervaren programmeur.

## Lees eerst
1. `AGENTS.md`.
2. `docs/r08-1-eisen.md`: **dit is de maatstaf.** Bij twijfel gaat dit voor.
3. `DESIGN.md`, dan `../../Designsysteem/01-regels.md` en `basis.css`, en `docs/ontwerp/r08-ontwerp.html`: open het in de browser en klik alles door, ook de dagen, de huis-iPad en Beheer.
4. `docs/r07-5-review.md` (fouten uit de vorige ronde).
5. De code die je raakt. Zoek gericht: `public/js/huistaken.js`, `vandaag.js`, `anytimers.js`, `macbook.js`, `rooster-engine.js`, `api.js`, `api/notifications/`, `supabase/` en `tests/mock/server.js`.

## Uitgangspunten
- Werk op branch `r08-vuilnis-prijs-anytimers` vanaf de laatste `main`. Niet mergen, geen force-push, geen productie-deploy.
- Zet als eerste de documenten van deze ronde in git: `docs/r08-1-eisen.md`, `docs/r08-2-opdracht-antigravity.md`, `docs/ontwerp/r08-ontwerp.html`, `DESIGN.md` en `README.md`. Laat de andere losse wijzigingen in `docs/` (r00, r01, `_vervallen/`, `maandafsluiting-aanzetten.md`) met rust.
- Supabase is gedeeld en live: alleen `sd_`, migraties additief en idempotent in `supabase/`, RLS aan. Voer geen migratie uit op de echte database; dat doet Claude Code.
- Geen geheimen in de repo.
- **Ik ben er niet bij.** Stel geen vragen. Kies bij twijfel het veiligste en zet het onder "Keuzes en aannames". Probeer een probleem maximaal drie keer en ga dan verder. Stop alleen als eisen elkaar tegenspreken: zet dat bovenaan het rapport, push wat er is en eindig met de korte prompt voor Claude Code.
- Bepaal zelf de fases en de volgorde in je plan en bouw ze achter elkaar. Rond elke fase af (testen, committen, pushen, rapport bijwerken) voordat je aan de volgende begint. Lukt een fase niet, zet dat in het rapport en ga door met wat er niet van afhangt.

## Wat je bouwt
Alle eisen uit `docs/r08-1-eisen.md`. Verwijs in plan en rapport naar de eisnummers.

Valkuilen:
- **Oorzaak van A1:** `sd_taak_statussen` is uniek op week en huisgenoot. De status hangt dus aan de persoon en niet aan de taak. De app, de checker, Beheer en de meldingen lezen allemaal zo.
- De meldingen op maandag en dinsdag gebruiken een `dedup_key` per week en persoon. Daardoor valt bij twee taken de tweede melding weg.
- Op zaterdag springt `getTaskWeekMonday` al naar de volgende week. C4 en B5 gaan over de week ervoor.
- `sd_melding_logs.soort` heeft een vaste lijst met toegestane waarden. Controleer de laatste versie in `supabase/`, en ook de soorten in de meldingenlijst en de push-bewaartijd.
- De ruilen veranderen wie een taak heeft. Bepaal de eigenaar altijd met `rooster-engine.js`, niet met wie de status zette.
- De prijs staat op elke turf (`sd_turven.prijs_centen`). Drie functies schrijven hem: `sd_add_turf`, `sd_add_activiteit_turf` en `sd_admin_correctie_turf`. Zoek steeds de laatste versie. Offline turven komen binnen met een eerder tijdstip.
- De app moet blijven werken zolang de migratie nog niet is uitgevoerd, en telefoons met de oude app moeten blijven werken nadat hij is uitgevoerd.
- De mock-server moet hetzelfde schema volgen als de echte database.
- Verhoog de versie van de service worker, anders houden telefoons de oude app.

## Niet doen
- Niets buiten de eisen. Een goed idee zet je onder "Suggesties" in het rapport.
- Geen tests aanpassen om ze groen te krijgen.
- `/api/monthly-close` en `sd_close_month` nooit op de echte omgeving aanroepen.
- De meldingen niet zonder `dry_run` aanroepen.

## Testen
- `npm test` groen.
- Voeg tests toe die halverwege een situatie beginnen: twee taken waarvan één gedaan, maandagbeurt gedaan en dan ruilen, zaterdag met open vrijdagbeurt, de week waarin dit live gaat, twee keer dezelfde planning, prijs terugzetten met turven op drie prijzen, ongedaan maken, turf op een huisactiviteit, offline turf van vóór de ingangsdatum, datum in een afgesloten maand, geen beheerder.
- Test de migratie in een losse testdatabase, twee keer achter elkaar, zoals `tests/db/r07-draaien.sh`. Lukt dat niet zonder Docker, zet het dan onder "Kon ik niet".
- Controleer met de browser alleen de schermen die veranderen: Vandaag, Taken en Anytimers op 390×844, Taken op de huis-iPad en Drankjes op 1440×900, in licht en donker. Smal 320 breed alleen op horizontale scroll. Doel: 0 console-errors. Hooguit één screenshot per scherm in `docs/screenshots/r08/`.

## Afronden
1. Schrijf **eerst** `docs/r08-3-plan.md` (techniek, fases, keuzes en aannames). Werk B, C en D uit met een voorbeeld per lastige regel. Push het plan, **stop** en geef de korte prompt voor Claude Code om het te controleren. Bouw pas als het kopje "Plancontrole" in het plan is ingevuld.
2. Houd `docs/r08-4-rapport.md` bij: per eis gedaan, deels of niet, met het bestand waar het zit.
3. Werk `README.md` en in `DESIGN.md` "Zo zit het in de code" en "Stand in de app" bij. Zet afwijkingen van het ontwerp met reden in het rapport.
4. Eindig in de chat met de korte prompt voor Claude Code (uit de skill app-bouwen).
