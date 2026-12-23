# Opdracht voor Antigravity: ronde 07, wie drinkt mee op een huisavond

Je bent de orchestrator: jij plant en bepaalt de techniek, en jij laat het daarna bouwen. Ik heb beschreven wát ik wil. Er is geen nieuw ontwerp: bouw met de bestaande stijl en onderdelen. Leg je keuzes kort uit in gewoon Nederlands; ik ben geen ervaren programmeur.

## Lees eerst
1. `AGENTS.md`.
2. `docs/r07-1-eisen.md`: **dit is de maatstaf.**
3. `DESIGN.md`, dan `../../Designsysteem/01-regels.md` en `basis.css`, en `docs/ontwerp/r06-ontwerp.html`.
4. `docs/r06-5-review.md` (fouten uit de vorige ronde).
5. `README.md` en de code in `public/js/`, `api/`, `supabase/`, `tests/`.

## Uitgangspunten
- Werk op branch `r07-huisavond-drinkers` vanaf de laatste `main`. Bestaat er nog een niet-gemergde branch met de fix voor Vandaag, gebruik die dan niet en noem het in het rapport. Niet mergen, geen force-push, geen productie-deploy.
- Zet eerst `docs/r07-1-eisen.md`, `docs/r07-2-opdracht-antigravity.md` en `README.md` in git. Laat `docs/_vervallen/` en `docs/maandafsluiting-aanzetten.md` met rust.
- Supabase is gedeeld en live: alleen `sd_`, migraties additief en idempotent in `supabase/`, RLS aan. Voer geen migratie uit op de echte database; dat doet Claude Code.
- Geen geheimen in de repo.
- **Ik ben er niet bij.** Stel geen vragen. Kies bij twijfel het veiligste en zet het onder "Keuzes en aannames". Probeer een probleem maximaal drie keer en ga dan verder. Stop alleen als eisen elkaar tegenspreken.
- Bepaal zelf de fases en bouw ze achter elkaar; test, commit en push na elke fase.

## Wat je bouwt
Alle eisen uit `docs/r07-1-eisen.md`. Verwijs in plan en rapport naar de eisnummers.

Valkuilen:
- De verdeling zit in de database bij de maandafsluiting (`sd_close_month`, laatste versie nagaan in `supabase/`) en mogelijk ook in de berekening van het lopende overzicht. Ze moeten dezelfde uitkomst geven. De rechtencontrole uit `migration_fix_close_month_rechten.sql` moet blijven werken.
- De app moet blijven werken zolang de nieuwe migratie nog niet is uitgevoerd.
- De mock-server moet hetzelfde schema volgen als de echte database.

## Niet doen
- Niets buiten de eisen.
- Geen tests aanpassen om ze groen te krijgen.
- `/api/monthly-close` en `sd_close_month` nooit op de echte omgeving aanroepen.

## Testen
- `npm test` groen. Voeg tests toe voor de verdeling (niet-drinker, alle genodigden, laatste drinker, afronding, ongedaan gemaakte turf, afgesloten maand).
- Test de migratie in een losse testdatabase, twee keer achter elkaar.
- Controleer elk gewijzigd scherm in de browser op 390×844, 320 breed en 1440×900, licht en donker: 0 console-errors, geen horizontale scroll. Screenshots in `docs/screenshots/r07/`.

## Afronden
1. Eerst `docs/r07-3-plan.md`, dan bouwen.
2. Houd `docs/r07-4-rapport.md` bij.
3. Werk `README.md` en `DESIGN.md` ("Zo zit het in de code", "Stand in de app") bij.
4. Eindig met de korte prompt voor Claude Code.
