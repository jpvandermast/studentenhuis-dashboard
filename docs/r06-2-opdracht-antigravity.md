# Opdracht voor Antigravity: ronde 06, nieuw ontwerp

Je bent de orchestrator: jij plant en bepaalt de techniek, en jij laat het daarna bouwen. Het uiterlijk en het gedrag zijn al goedgekeurd: ontwerp zelf geen schermen. Leg je keuzes kort uit in gewoon Nederlands; ik ben geen ervaren programmeur.

Alle paden zijn vanaf de repo `04 Apps/studentenhuis-dashboard/app`. `../../Designsysteem/` is de algemene map.

## Lees eerst
1. `AGENTS.md`: vaste regels voor dit project.
2. `docs/r06-1-eisen.md`: **dit is de maatstaf.** Bij twijfel gaat dit voor.
3. `DESIGN.md`, dan `../../Designsysteem/01-regels.md` en `basis.css`, en `docs/ontwerp/thema.css`.
4. `docs/ontwerp/r06-ontwerp.html`: open het in de browser en klik **elk** scherm door. Kies bovenaan bij Toestel de telefoon, de huis-iPad, de kleine iPad en de MacBook, en bij Toestand ook leeg, laden, mislukt en geen internet. Maak screenshots als vergelijking.
5. Per extra skill het `SKILL.md` in de globale skill-map. Skills zijn richtlijnen: bij strijd gaan de eisen en `AGENTS.md` voor. Installeer zelf niets.
6. `docs/r05-4-rapport.md`, `docs/r05-5-review.md`, `README.md` en de code in `public/`, `supabase/` en `tests/`.

## Uitgangspunten
- Werk op branch **`r06-nieuw-ontwerp`**, vanaf de laatste `origin/main`. Doe eerst `git fetch`: de lokale `main` loopt achter, want de maandafsluiting is er op 23 december bij gekomen. Niet mergen, geen force-push, geen productie-deploy. Claude Code controleert.
- `DESIGN.md`, `docs/r06-*` en `docs/ontwerp/` zijn nieuw en staan nog niet in git, en `README.md` is aangepast. Commit die als eerste op de branch. Laat `docs/_vervallen/` met rust.
- Vercel ziet niets buiten de repo. Zet de inhoud van `basis.css` en `thema.css` dus in de app zelf.
- Het ontwerp is een voorbeeld, geen code om over te nemen. Bouw het op de bestaande data, rechten en logica.
- Bouw voort op wat er is. De losse logicabestanden, de offline wachtrij, het vanzelf bijwerken en de serverfuncties blijven, behalve waar een eis iets anders vraagt.
- Geen nieuwe pakketten en geen build-stap.
- Supabase is gedeeld: alleen `sd_`, additief en idempotent, RLS aan. Voer zelf geen migratie uit.
- **Ik ben er niet bij.** Stel geen vragen en wacht nergens op. Is iets onduidelijk, kies dan het veiligste en zet het onder "Keuzes en aannames" in het plan. Sla over wat alleen ik kan. Stop alleen als twee eisen elkaar tegenspreken. Probeer een probleem maximaal drie keer en ga dan verder.
- Bepaal zelf de fases en bouw ze achter elkaar. Rond elke fase af (testen, committen, pushen, rapport) voordat je aan de volgende begint. Logische volgorde: designsysteem en icoon, telefoon, huis-iPad, MacBook, eindcontrole. Lukt een fase niet, zet dat in het rapport en ga door met wat er niet van afhangt.

## Wat je bouwt
Alle eisen in `docs/r06-1-eisen.md`. Verwijs in plan en rapport naar de eisnummers. Valkuilen:
- **De preview en de live app delen één database.** Verander geen bestaande functie in `migration_r06.sql`. Maak nieuwe functies met een nieuwe naam, en zet het dichtzetten van oude rechten in `migration_r06_na_live.sql` (eis I2).
- `sd_undo_ruil` mag nu door iedereen aangeroepen worden, ook zonder login. Goedgekeurde ruilen staan in `sd_ruilverzoeken` en `sd_taak_overdrachten`, oudere in `sd_taak_ruilen`. Terugdraaien moet voor allebei werken, zonder rijen te verwijderen.
- Een bak tijd verwijderen is nu al een vinkje (`verwijderd_op`), geen echt verwijderen. Houd dat zo.
- Verwijderen met "Ongedaan maken" kan niet door opnieuw toevoegen: dan ontstaat een nieuwe rij zonder de oude reacties. Stel het echte verwijderen uit.
- Is de migratie nog niet uitgevoerd, dan moet de app gewoon openen. Laat alleen de knoppen weg die de nieuwe functies nodig hebben.
- `admin.js` en `settings.js` kunnen meer dan het ontwerp laat zien. Maak eerst een lijst van alle functies en vink die in het rapport af, zodat er niets verdwijnt (eis G4).
- Voeg nieuwe bestanden toe aan de lijst in `public/sw.js` en verhoog de versie.

## Niet doen
- Niets bouwen wat niet in de eisen staat. Ideeën → "Suggesties" in het rapport.
- Geen kleuren of maten verzinnen. Ontbreekt er een, kies de dichtstbijzijnde uit het systeem en meld het.
- Geen tests verwijderen of versoepelen om ze groen te krijgen. Aanpassen alleen zoals de eisen zeggen.
- Vercel Cron, meldingstijden, Auth-instellingen en `api/monthly-close.js` niet aanraken.

## Testen
- `npm test` groen, met nieuwe tests voor in elk geval B4, C4, C6, D5, D7, F6, F7, F8 en H2.
- Start `node tests/mock/server.js` en breid de mock uit voor de nieuwe functies. Test als huisgenoot, nieuwe huisgenoot, iPad en admin.
- Browser-agent: elk scherm op de maten uit Z2, licht en donker. Leg je screenshot naast het ontwerp en herstel de verschillen. Zet ze in `docs/screenshots/r06/`.
- Test met lange namen, lege lijsten, geen verbinding en een iPad die open blijft staan rond 20:00 en 08:00.
- Controleer het thema met `python3 ../../Designsysteem/controle-contrast.py docs/ontwerp/thema.css`.

## Afronden
1. Schrijf **eerst** `docs/r06-3-plan.md` (techniek, fases, skills, keuzes en aannames) en bouw daarna zonder te wachten door.
2. Houd `docs/r06-4-rapport.md` bij na elke stap: per eis gedaan, deels of niet, met het bestand.
3. Zet afwijkingen van het ontwerp apart in het rapport, met de reden.
4. Werk `DESIGN.md` ("Zo zit het in de code" en "Stand in de app"), `AGENTS.md` en `README.md` bij.
5. Eindig in de chat met de korte prompt voor Claude Code. Zet daarin dat `migration_r06.sql` na een goede controle en vóór het keuren van de preview wordt uitgevoerd, en `migration_r06_na_live.sql` pas na het mergen.
