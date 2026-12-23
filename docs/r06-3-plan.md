# Plan ronde 06: nieuw ontwerp (Huize Simba)

*Branch: r06-nieuw-ontwerp · Uitvoering: in één keer · Live zetten: eerst preview*

## Wat ik heb gelezen
- `AGENTS.md`: gedeeld Supabase-project `tzqeokyogankvajfehul` (alleen `sd_`-objecten, additief/idempotent, RLS aan), CommonJS in `api/`, geen build-stap, geen echte meldingen/mails tijdens testen, maandafsluiting staat sinds 23 dec 2026 in `vercel.json` op `0 1 1 * *`.
- `docs/r06-1-eisen.md` & `docs/r06-2-opdracht-antigravity.md`: complete eisenlijst A1–Z4, inclusief database-veiligheid (`migration_r06.sql` naast live app, dichtzetten in `migration_r06_na_live.sql`), custom datum/tijdkeuze, 6s uitgesteld ongedaan maken en volledige G4-functiepariteit.
- `DESIGN.md`, `../../Designsysteem/01-regels.md`, `../../Designsysteem/basis.css`, `docs/ontwerp/thema.css`: kleuren, typografie, maten, rondingen, iconen (Phosphor) en leeuwen-icoon.
- `docs/ontwerp/r06-ontwerp.html`: in de browser geopend en elk scherm doorgeklikt op Telefoon, Huis-iPad, Kleine iPad en MacBook, inclusief licht/donker, Pop-up en alle 5 toestanden.
- `docs/r05-4-rapport.md`, `docs/r05-5-review.md`, `README.md`, en code in `public/`, `api/`, `supabase/`, `tests/`.

## Skills
| Skill | Status | Pad | Gelezen | Drie kernregels (eigen woorden) | Waar toegepast |
|---|---|---|---|---|---|
| apple-design | Handig | ~/.gemini/config/skills/apple-design/SKILL.md | ja | 1. Contrast minstens 4,5:1 en tikvlakken ≥44px mobiel. 2. Eén kleur betekent één ding, semantic tokens voor licht en donker. 3. Feedback in de interface met undo voor omkeerbare acties; waarschuwing alleen bij onomkeerbaar. | Alle schermen, `thema.css`, `basis.css`, `ds-ui.js` (H1–H3) |
| mobile-native | Handig | ~/.gemini/config/skills/mobile-native/SKILL.md | ja | 1. `viewport-fit=cover` + `env(safe-area-inset-*)` en `100dvh`. 2. Hover alleen achter `(hover: hover) and (pointer: fine)` en invoer ≥16px (hier 17px). 3. `overscroll-behavior: none`/`contain`, `touch-action: manipulation` en `user-select: none` op knoppen. | `public/index.html`, `public/css/app.css` |
| break-ui | Handig | ~/.gemini/config/skills/break-ui/SKILL.md | ja | 1. `min-width: 0` op tekstkolommen en `flex-shrink: 0` op avatars, iconen en acties. 2. `overflow-wrap: anywhere` voor lange e-mails/namen en `tabular-nums` voor getallen. 3. Stress-testen met lange namen, lege lijsten en 320px breedte. | `public/css/app.css`, browsercontrole Fase 5 |
| ui-ux-pro-max | Handig | ~/.gemini/config/skills/ui-ux-pro-max/SKILL.md | ja | 1. Toegankelijkheid eerst (`aria-label`, `:focus-visible`, `prefers-reduced-motion`). 2. Voorspelbare navigatie (≤5 onderste tabs, duidelijke actieve staat). 3. Duidelijke laad-, leeg- en foutstaten zonder layout shift. | `ds-ui.js`, `nav-ui.js`, alle schermen (Z1, Z2) |

## Designsysteem
- `DESIGN.md` gelezen: ja · algemene regels gelezen: ja, versie 1.0 · ontwerp doorgeklikt: ja (Telefoon, Huis-iPad, Kleine iPad, MacBook + licht/donker + pop-up + toestanden)
- Waar de kleuren en maten in de code komen: `public/css/thema.css` (kopie van `docs/ontwerp/thema.css`), `public/css/basis.css` (kopie van `../../Designsysteem/basis.css`) en `public/css/app.css` (app-specifieke layout).

## Techniek (mijn keuzes)
- Stack: bestaande statische HTML/CSS/JS zonder build-stap in `public/`, CommonJS serverfuncties in `api/`, geen nieuwe npm-pakketten.
- Icoonset: `public/js/ds-icons.js` met ingebouwde Phosphor `<symbol>` SVG-sprite (filled + regular varianten uit `r06-ontwerp.html`).
- Gedeelde UI: `public/js/ds-ui.js` (unified sheet/window/sidepanel, eigen kalender, scroll-snap tijdwiel, verjaardagswiel, toast met 6s uitgesteld ongedaan maken, bevestigingspaneel en toestanden).
- Pure logica: `public/js/r06-logica.js` (UMD, browser + Node tests) voor pop-upwachtrij, bak-tijdrechten, anytimer-historie, ruil-aanpassingen, iPad-identiteit/inactiviteit/thema-timer en deferred-action queue.
- Datamodel: nieuwe tabel `sd_ruil_aanpassingen` en `sd_r06_*`-functies in `supabase/migration_r06.sql`; dichtzetten van `sd_bak_delete_tijd` en `sd_undo_ruil` in `supabase/migration_r06_na_live.sql`.

## Fases
- **Fase 0:** Branch `r06-nieuw-ontwerp` vanaf `origin/main`, doc-commit, plan en startrapport.
- **Fase 1:** Designsysteem (CSS, icoon, manifest, SW v10), `ds-icons.js`, `ds-ui.js`, `r06-logica.js`, migraties, `api.js`/`event.js`, mock-server en r06 unit/SQL-tests. (A1–A5, C4, C6, D5–D7, F6–F8, H1–H3, I1–I2, Z1)
- **Fase 2:** Telefoon — 5 tabs, Vandaag (+ pop-ups), Turven/Bak tijden/Anytimers, Taken/Rooster/Ruilen, Agenda/Prikkers, Meer en Inloggen. (B1–B5, C1–C6, D1–D8, E1–E4)
- **Fase 3:** Huis-iPad — linker rail (6 tabs), Turven beginscherm, Bak tijden cijferblok, Anytimers whiteboard, Taken kaarten, Agenda maandkalender, Meer, Wie ben je?, inactiviteit en auto-donker 20:00–08:00. (F1–F9)
- **Fase 4:** MacBook beheer — 12 onderdelen in 5 groepen, `.ds-table` + 400px zijpaneel, Overzicht (incl. G2b) en volledige G4-functiepariteit. (G1–G4)
- **Fase 5:** Eindcontrole (`npm test`, contrast, browserchecks op alle Z2-formaten licht & donker, screenshots in `docs/screenshots/r06/`), documentatie (`DESIGN.md`, `AGENTS.md`, `README.md`, rapport). (Z1–Z4)

## Aanpak in gewone taal
Eerst zet ik de nieuwe basis klaar (kleuren, maten, leeuwen-icoon, Phosphor-iconen, eigen kalender en tijdwiel, en de uitgestelde "Ongedaan maken"-knop), samen met de veilige database-toevoegingen die de huidige live app niet verstoren. Daarna bouw ik achtereenvolgens de telefoon, de huis-iPad en de MacBook-beheerweergave exact volgens het goedgekeurde ontwerp, maar op de bestaande echte logica en rechten. Tot slot test ik alles in de browser op alle schermformaten in licht en donker, vergelijk ik de screenshots met het ontwerp en rond ik het rapport af voor Claude Code.

## Stappen
| # | Stap | Eisen | Bestanden | Hoe ik test |
|---|---|---|---|---|
| 0 | Branch, doc-commit, plan & rapport | — | `docs/r06-3-plan.md`, `docs/r06-4-rapport.md` | `git status`, `git log` |
| 1 | CSS, iconen, manifest, SW, UI-kit, logica, SQL & mock | A1–A5, I1–I2, H1–H3 | `public/css/*`, `public/icons/*`, `public/js/ds-*.js`, `public/js/r06-logica.js`, `supabase/migration_r06*.sql`, `tests/mock/server.js` | `npm test`, contrastcheck |
| 2 | Telefoon (5 tabs, panelen, inloggen) | B1–B5, C1–C6, D1–D8, E1–E4 | `public/js/app.js`, `vandaag.js`, `bak-tijden.js`, `anytimers.js`, `huistaken.js`, `agenda.js`, `datumprikker.js`, `r04-ui.js`, `r05-ui.js`, `settings.js`, `nav-ui.js` | `npm test` |
| 3 | Huis-iPad (6 rails, whiteboard, auto-donker) | F1–F9 | `public/js/app.js`, `bak-tijden.js`, `anytimers.js`, `huistaken.js`, `agenda.js`, `settings.js`, `clock-wakelock.js` | `npm test` |
| 4 | MacBook beheer (tabellen + zijpaneel + G4) | G1–G4 | `public/js/macbook.js`, `public/js/admin.js` | `npm test` |
| 5 | Browsertests, screenshots, docs & push | Z1–Z4 | `docs/screenshots/r06/*`, `DESIGN.md`, `AGENTS.md`, `README.md`, `docs/r06-4-rapport.md` | browser 5 formaten + `npm test` |

## Data (Supabase)
- Nieuwe tabel: `public.sd_ruil_aanpassingen` (RLS aan: lezen alleen aanvrager/ontvanger/admin, schrijven via RPC/admin).
- Nieuwe functies in `supabase/migration_r06.sql` (allemaal `SECURITY DEFINER`, `search_path = public`, geen `anon`-rechten): `sd_r06_bak_delete_tijd`, `sd_r06_admin_get_deleted_bak_tijden`, `sd_r06_admin_restore_bak_tijd`, `sd_r06_get_ruil_aanpassingen`, `sd_r06_request_ruil_aanpassing`, `sd_r06_respond_ruil_aanpassing`, `sd_r06_admin_undo_ruil`.
- Dichtzetten van oude functies apart in `supabase/migration_r06_na_live.sql`: `sd_bak_delete_tijd` (C4) en `sd_undo_ruil` (D7, alleen admin/geen anon).
- Migraties worden **niet** op de echte database uitgevoerd door mij; dat doet Claude Code.

## Keuzes en aannames
- **Maandafsluiting-tekst (G2b):** `origin/main` heeft `/api/monthly-close` in `vercel.json` (`0 1 1 * *`), dus `"Gaat vanzelf op de 1e"` klopt en wordt getoond.
- **Bestaande functies ongemoeid (I2):** Als de nieuwe `sd_r06_*`-RPC's nog niet op de database staan (`42883`/`PGRST202`), opent de app zonder foutmelding en verbergt alleen de nieuwe knoppen die die functies nodig hebben.
- **Eigen tijdwiel met niet-5-minuten (A3):** Een bestaande tijd zoals `20:03` blijft exact `20:03` zolang de gebruiker het minutenwiel niet aanraakt.
- **Ongedaan maken (H1/H2):** Echte verwijder-call wordt 6s uitgesteld in een wachtrij; bij `pagehide`/`visibilitychange` (hidden) wordt die direct uitgevoerd zodat sluiten binnen 6s het verwijderen afmaakt.
- **Pop-up eenmaligheid (B4):** Opgeslagen per `huisgenoot_id` in `localStorage` (`sd_r06_seen_popups_v1`). Sluiten of "Later" markeert hem gezien op dat apparaat; hij blijft wel onder "Wacht op jou" staan tot hij beantwoord is.

## Wat ik niet kan doen
- `supabase/migration_r06.sql` en `migration_r06_na_live.sql` uitvoeren op de echte database (mag niet volgens `AGENTS.md`; Claude Code voert `migration_r06.sql` uit vóór preview-keuring en `migration_r06_na_live.sql` pas na merge).
- De Vercel-preview bekijken op een echte iPhone, fysieke huis-iPad en MacBook (dat doet Josse).
- Branch mergen naar `main` (alleen Claude Code).
