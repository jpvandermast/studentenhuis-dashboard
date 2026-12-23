# Plan ronde 07: wie drinkt mee op een huisavond

*Branch: r07-huisavond-drinkers, vanaf `main` (`f3bf117`) · Gebouwd door Claude Code · Eerst preview*

## Wat ik heb gelezen
`AGENTS.md`, `docs/r07-1-eisen.md`, `DESIGN.md`, `../../Designsysteem/01-regels.md`, `docs/ontwerp/r06-ontwerp.html`, `docs/r06-5-review.md`, `README.md` en de code in `public/js/`, `api/`, `supabase/` en `tests/`.

## Hoe het nu werkt
- De verdeling zit alleen in `sd_close_month` (laatste versie: `migration_r01.sql` plus `migration_fix_close_month_rechten.sql`).
- Het lopende overzicht verdeelt nog niets. Daar staat "Wordt gedeeld aan het eind van de maand".

## Aanpak in gewone taal
De database houdt per activiteit bij wie niet meedrinkt. Eén functie bepaalt wie er meebetaalt. De maandafsluiting, het lopende overzicht en "jouw deel" gebruiken allemaal die functie, zodat ze niet uit elkaar kunnen lopen. De regels (alleen de beheerder, minstens één drinker, dicht na afsluiten) staan in de database en niet alleen in het scherm.

## Fases
| # | Wat | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 1 | Database | A1–A6, B1–B5 | `supabase/migration_r07.sql` | Losse Postgres, migratie twee keer, alle gevallen nagespeeld |
| 2 | Testserver en tests | B1–B5 | `tests/mock/server.js`, `tests/r07-*.test.js` | `npm test` |
| 3 | Schermen | A1–A5, B4, C1, D1, D2, E1 | `agenda.js`, `macbook.js`, `jaaroverzicht.js`, `vandaag.js`, `app.js`, `api.js` | Browser op 390, 320 en 1440, licht en donker |
| 4 | Documentatie | — | rapport, `README.md`, `DESIGN.md`, `AGENTS.md` | nalezen |

## Data
- Nieuwe tabel `sd_activiteit_niet_drinkers` (RLS aan, iedereen leest, schrijven alleen via de functie).
- Nieuwe kolom `sd_activiteit_genodigden.toegevoegd_door_beheer`.
- Nieuwe functie `sd_r07_admin_zet_deelnemer`, plus interne hulpfuncties `sd_r07_*`.
- Aangepast: `sd_close_month` (alleen de keuze van de deelnemers; de rechtencontrole blijft), `sd_get_jaaroverzicht` en `sd_get_huistaken_state`.
- Zolang de migratie niet is uitgevoerd, laat de app de nieuwe onderdelen weg en werkt de rest zoals nu.
