# Rapport ronde 03: nieuwe navigatie en anytimer-fix (Fase 1)

**Branch:** `r03-navigatie-en-functies` (gepusht, niet gemerged) · **Laatste commit:** *(volgt na commit)* · **Status:** bezig (Stap 0)

## Voortgangslogboek
- [x] Stap 0: Branch `r03-navigatie-en-functies` aangemaakt, `docs/r03-3-plan.md` en `docs/r03-4-rapport.md` opgezet
- [x] Stap 1: SQL eenmalige omwisseling, omgedraaide matrix-logica en tests (A1, A4, A5, A6, A8, Z2)
- [x] Stap 2: Anytimers UI op Huis-iPad en MacBook Admin (A1, A2, A3, A6, A7)
- [x] Stap 3: Herbruikbare navigatiecomponenten, 5 mobiele tabs en Vandaag-startscherm (B1, B2-basis, B4, B9)
- [x] Stap 4: Taken, Agenda-segmentbalk, Meer, Huis-iPad (48 px + tandwiel) en MacBook (4 groepen) (B3, B6-basis, B8, B9, B10, B12)
- [ ] Stap 5: Browsercontrole op 390×844, 1024×768, 1194×834 en 1440×900 (donker & licht) + screenshots (A2, A3, B1–B12, Z3)
- [ ] Stap 6: Documentatie (`AGENTS.md`, `README.md`), eindrapport en korte prompt voor Claude Code (B8, Z1, Z4, Z5)

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| A1 | gedaan | `public/js/anytimers-logica.js`, `public/js/anytimers.js`, `public/js/admin.js` | `npm test` + browser volgt (Stap 5) | Kolom = houder, rij = op wie; hoeklabel en uitleg op iPad en MacBook bijgewerkt |
| A2 | gedaan (code; browser volgt) | `public/js/anytimers.js`, `public/js/admin.js`, `public/css/style.css` | browser (Stap 5) | `slice(0, 3)` / `slice(0, 4)` verwijderd; volledige namen verticaal op iPad en horizontaal (≤1120 px verticaal) op MacBook |
| A3 | gedaan (code; browser volgt) | `public/css/style.css` | browser (Stap 5) | 11×11 bord past zonder horizontale scroll; admin `−`/`+` knoppen 30–34 px hoog onder getal |
| A4–A6 | gedaan | `supabase/migration_r03.sql`, `public/js/anytimers-logica.js` | `tests/r03-anytimers-omwisseling.test.js` | Zelf-beschermde eenmalige omwisseling voor `bron = 'admin'` + correctielog; 25-rijen testdataset geverifieerd |
| A7 | gedaan (code; browser volgt) | `public/js/admin.js` | browser (Stap 5) | `data-houder`/`data-op` op nieuwe kolommen/rijen; correctielog toont `"X heeft nu N anytimers op Y"` |
| A8 | gedaan | `tests/r02-anytimers.test.js` | `npm test` (48/48 groen) | Alleen de richting-assertions van `berekenHuisMatrix` aangepast (zie onder) |
| B1 | gedaan (code; browser volgt) | `public/index.html`, `public/js/nav-ui.js`, `public/js/app.js` | browser (Stap 5) | 5 hoofdtabs op telefoon: Vandaag, Turven, Taken, Agenda, Meer; opent op Vandaag; `aria-current="page"` |
| B2 (basis) | gedaan | `public/js/vandaag-logica.js`, `public/js/vandaag.js`, `public/js/app.js` | `tests/r03-vandaag-logica.test.js` + browser (Stap 5) | Openstaande acties (RSVP, ruilverzoeken, bijna-sluitende prikkers), Snel turven in 1 tik (+1 standaardproduct), Jouw taak, Eerstvolgende in agenda; Boodschappen/eetpoll volgen in Fase 2 |
| B3 | gedaan | `public/js/huistaken.js`, `public/js/nav-ui.js` | `tests/r03-navigatie.test.js` + browser (Stap 5) | Taken vervangt Mijn taak & Rooster met 3 segmenten (`Mijn taak \| Rooster \| Ruilen`); Alle taakbeschrijvingen via knop in Rooster en tik op taaknaam |
| B4 | gedaan (code; browser volgt) | `public/index.html`, `public/js/nav-ui.js`, `public/js/app.js` | browser (Stap 5) | Turven behoudt 3 segmenten (`Turven \| Bak-tijden \| Anytimers`), Jaaroverzicht blijft knop, namen/iconen Turven en Agenda ongewijzigd |
| B6 (basis) | gedaan | `public/js/settings.js`, `public/js/push-ui.js`, `public/css/style.css` | `tests/r03-navigatie.test.js` + `tests/agenda-alle-huisgenoten.test.js` | Meer met kop "Instellingen & meer", groepen *Jouw app*, *Account*, *Overzichten* (Jaaroverzicht, Alle taakbeschrijvingen), *Beheer*; Boodschappen & Mijn verjaardag volgen in Fase 2 |
| B8 | gedaan (tabel onder) | alle schermen | `npm test` + controle tabel onder | Alle functies uit onderzoek §2 behouden en in kaart gebracht |
| B9 | gedaan | `public/css/style.css`, `public/js/nav-ui.js`, `public/js/huistaken.js` | `tests/r03-navigatie.test.js` + browser (Stap 5) | Segmentknoppen ≥ 44 px (`52 px` onderbalk), geneste subtabs in Rooster verwijderd (nu modal) |
| B10 | gedaan | `public/index.html`, `public/js/app.js`, `public/css/style.css` | `tests/r03-navigatie.test.js` + browser (Stap 5) | iPad behoudt `Turven \| Huistaken \| Agenda` + tandwiel rechts (`aria-label="Instellingen"`), knoppen en segmenten ≥ 48 px, 5-min auto-terugkeer naar Turven |
| B12 | gedaan | `public/js/macbook.js`, `public/css/style.css` | `tests/r03-navigatie.test.js` + browser (Stap 5) | MacBook-zijbalk gegroepeerd in 4 groepen (*Algemeen*, *Turven & huis*, *Rooster & agenda*, *Systeem*) |
| B5, B7, B11, B13–B16, C1–C5, D1–D6, E1–E5, F1–F5, H5 | open (Fase 2) | — | — | In `docs/r03-3-plan.md` gepland voor ronde `r04` |
| G1–G3, H1–H4 | open (Fase 3) | — | — | In `docs/r03-3-plan.md` gepland voor ronde `r05` |
| Z1–Z5 | bezig | — | — | Wordt per stap gecontroleerd |

## Functie → nieuwe plek (Eis B8)
*(Wordt bijgewerkt na afronding van Stap 4.)*

## Aangepaste tests (Eis A8)
- `tests/r02-anytimers.test.js` (test `'L3/M1 (omgedraaid in r03 A1/A8): ...'`): alleen de verwachtingen op `berekenHuisMatrix` aangepast zodat `rows[i].op` de "op wie"-rij is en `cells[j].houder_id` de "houder"-kolom (vóór r03 was dit omgekeerd). Geen tests verwijderd.

## Keuzes die ik maakte
- **Uitvoering in rondes (Fase 1):** Deze ronde levert alle eisen uit onderdeel A (anytimer-bord omdraaien + eenmalige data-omwisseling) en de volledige nieuwe navigatiestructuur (onderdeel B-basis). Verjaardagen, Samen eten, Woonkamer reserveren, Boodschappen (Fase 2) en Meldingenlijst/Agenda-filters/Cron-test (Fase 3) staan uitgewerkt in `docs/r03-3-plan.md` voor de vervolgrondes.

## Testresultaten
- Build: geen build-stap (statische `public/` + CommonJS `api/`)
- Tests: 57 van 57 groen (`npm test`) — na Stap 4
- Browsercontrole: *(volgt na Stap 5)*
- Screenshots: `docs/screenshots/r03/` *(volgt na Stap 5)*

## Gewijzigde en nieuwe bestanden
- `docs/r03-3-plan.md` — uitvoeringsplan voor ronde 03 (Fase 1, 2 en 3)
- `docs/r03-4-rapport.md` — rapportage van voortgang en testresultaten

## Data en migraties
- `supabase/migration_r03.sql` — maakt zelf-beschermde functie `sd_r03_swap_anytimers_once()` en wisselt eenmalig `houder_id`/`op_id` om op `sd_anytimers` (`WHERE bron = 'admin'`) en `sd_anytimer_correcties` — **nog niet uitgevoerd op de echte database**

## Wat niet lukte
- *(Nog niets.)*

## Kon ik niet (voor Claude Code)
Claude Code probeert deze taken eerst zelf. Pas wat dan nog overblijft, gaat naar Josse.
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r03.sql` uitvoeren op echte database | — | Mag niet op de echte database (`AGENTS.md`) | Claude Code na controle |
| Branch `r03-navigatie-en-functies` mergen naar `main` | — | Alleen Claude Code merget naar `main` (`AGENTS.md`) | Claude Code na controle |

## Suggesties (niet gebouwd)
- *(Volgt bij afronding indien van toepassing.)*
