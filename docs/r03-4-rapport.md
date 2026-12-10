# Rapport ronde 03: nieuwe navigatie en anytimer-fix (Fase 1)

**Branch:** `r03-navigatie-en-functies` (gepusht, niet gemerged) · **Laatste code/screenshot-commit:** `e087d5e` · **Status:** klaar (Fase 1)

## Voortgangslogboek
- [x] Stap 0: Branch `r03-navigatie-en-functies` aangemaakt, `docs/r03-3-plan.md` en `docs/r03-4-rapport.md` opgezet (`945291b`)
- [x] Stap 1: SQL eenmalige omwisseling, omgedraaide matrix-logica en tests (A1, A4, A5, A6, A8, Z2) (`c63032d`)
- [x] Stap 2: Anytimers UI op Huis-iPad en MacBook Admin (A1, A2, A3, A6, A7) (`4b25573`)
- [x] Stap 3: Herbruikbare navigatiecomponenten, 5 mobiele tabs en Vandaag-startscherm (B1, B2-basis, B4, B9) (`025a0fb`)
- [x] Stap 4: Taken, Agenda-segmentbalk, Meer, Huis-iPad (48 px + tandwiel) en MacBook (4 groepen) (B3, B6-basis, B8, B9, B10, B12) (`f136c9a`)
- [x] Stap 5: Browsercontrole op 390×844, 1024×768, 1194×834 en 1440×900 (donker & licht) + 10 screenshots + MacBook matrix CSS-fix (`e087d5e`)
- [x] Stap 6: Documentatie (`AGENTS.md`, `README.md`), eindrapport en korte prompt voor Claude Code (B8, Z1, Z4, Z5)

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| A1 | gedaan | `public/js/anytimers-logica.js`, `public/js/anytimers.js`, `public/js/admin.js` | `npm test` + browser iPad & MacBook | Kolom = houder, rij = op wie; hoeklabel en uitleg bijgewerkt; kolom Josse / rij Annabel = 1 |
| A2 | gedaan | `public/js/anytimers.js`, `public/js/admin.js`, `public/css/style.css` | browser 1024×768, 1194×834, 1440×900 | `slice(0, 3)`/`slice(0, 4)` verwijderd; volledige namen verticaal op iPad, horizontaal op MacBook |
| A3 | gedaan | `public/css/style.css` | browser 1024×768, 1194×834, 1440×900 | 11×11 bord past zonder horizontale scroll; MacBook `−`/`+` 32×32 px zonder overlap |
| A4–A6 | gedaan (SQL wacht op Claude Code) | `supabase/migration_r03.sql`, `public/js/anytimers-logica.js` | `tests/r03-anytimers-omwisseling.test.js` + `tests/r03-sql-migratie.test.js` + browser mobiel/iPad | Zelf-beschermde eenmalige omwisseling voor `bron = 'admin'` + correctielog; Josse "Van mij" = 8, "Op mij" = 1 |
| A7 | gedaan | `public/js/admin.js` | browser 1440×900 (normale klik op `+`) | Klik op `+` (Josse/Annabel) geeft direct waarde 2 en log `"Josse heeft nu 2 anytimers op Annabel"` |
| A8 | gedaan | `tests/r02-anytimers.test.js` | `npm test` (57/57 groen) | Alleen richting-assertions van `berekenHuisMatrix` aangepast (zie onder) |
| B1 | gedaan | `public/index.html`, `public/js/nav-ui.js`, `public/js/app.js` | `tests/r03-navigatie.test.js` + browser 390×844 | 5 hoofdtabs (`Vandaag`, `Turven`, `Taken`, `Agenda`, `Meer`), opent op Vandaag, `aria-current="page"` |
| B2 (basis) | gedaan (Fase 1) | `public/js/vandaag-logica.js`, `public/js/vandaag.js`, `public/js/app.js` | `tests/r03-vandaag-logica.test.js` + browser 390×844 | Openstaande acties (RSVP, ruilverzoeken, bijna-sluitende prikker), +1 standaardproduct in 1 tik zonder scrollen, Jouw taak, Eerstvolgende in agenda. Boodschappenkaart & eetpolls volgen in Fase 2 |
| B3 | gedaan | `public/js/huistaken.js`, `public/js/nav-ui.js` | `tests/r03-navigatie.test.js` + browser 390×844 | Taken vervangt Mijn taak & Rooster met 3 segmenten (`Mijn taak \| Rooster \| Ruilen`); Alle taakbeschrijvingen via knop in Rooster en tik op taaknaam |
| B4 | gedaan | `public/index.html`, `public/js/nav-ui.js`, `public/js/app.js` | `tests/r03-navigatie.test.js` + browser 390×844 | Turven behoudt 3 segmenten (`Turven \| Bak-tijden \| Anytimers`), Jaaroverzicht blijft knop, iconen & namen Turven/Agenda ongewijzigd |
| B6 (basis) | gedaan (Fase 1) | `public/js/settings.js`, `public/js/push-ui.js`, `public/css/style.css` | `tests/r03-navigatie.test.js` + `tests/agenda-alle-huisgenoten.test.js` + browser 390×844 | Meer met kop `"Instellingen & meer"`, 4 groepen (*Jouw app*, *Account*, *Overzichten*, *Beheer*). Boodschappen & Mijn verjaardag volgen in Fase 2 |
| B8 | gedaan | hele `public/` + tabel onder | browser + code-controle | Alle bestaande functies uit `r03-0-onderzoek-ui.md` §2 zijn behouden |
| B9 | gedaan | `public/css/style.css`, `public/js/nav-ui.js`, `public/js/huistaken.js` | browser 390×844 (`44 px` / `52 px`) | Onderbalk 52 px, segmenten 44 px, geen geneste subtabs |
| B10 | gedaan | `public/index.html`, `public/js/app.js`, `public/css/style.css` | browser 1194×834 & 1024×768 | Bovenbalk `Turven \| Huistaken \| Agenda` + tandwiel rechts (`aria-label="Instellingen"`), knoppen en segmenten 48 px, 5-min terugkeer naar Turven |
| B12 | gedaan | `public/js/macbook.js`, `public/css/style.css` | `tests/r03-navigatie.test.js` + browser 1440×900 | Zijbalk in 4 groepen (*Algemeen*, *Turven & huis*, *Rooster & agenda*, *Systeem*) met alle 12 onderdelen |
| B5, B7, B11, B13–B16, C1–C5, D1–D6, E1–E5, F1–F5, H5 | open (Fase 2) | — | — | Gepland in `docs/r03-3-plan.md` voor ronde `r04` |
| G1–G3, H1–H4 | open (Fase 3) | — | — | Gepland in `docs/r03-3-plan.md` voor ronde `r05` |
| Z1 | gedaan | `tests/r03-*.test.js`, `public/sw.js` | `npm test` (57/57 groen) | Nieuwe tests voor omwisseling, Vandaag-logica en navigatie |
| Z2 | gedaan (klaargezet) | `supabase/migration_r03.sql` | `tests/r03-sql-migratie.test.js` | Additief, idempotent, `sd_`-prefix, `SECURITY DEFINER`, niet uitgevoerd op echte DB |
| Z3 | gedaan | `docs/screenshots/r03/*.png` | browser 390×844, 1024×768, 1194×834, 1440×900 (donker & licht) | 0 console-errors, 0 horizontale scroll, contrast gecontroleerd |
| Z4 | gedaan | mock-server tijdens test | geen `/api/notifications/cron` of echte push gedraaid | Geen echte meldingen of mails naar huisgenoten verstuurd |
| Z5 | gedaan | `AGENTS.md`, `README.md` | nagelezen | Nieuwe indeling en actuele meldingsregel bijgewerkt |

## Functie → nieuwe plek (Eis B8)
Volledige controle tegen hoofdstuk 2 van `docs/r03-0-onderzoek-ui.md`:

| Apparaat | Bestaande functie | Nieuwe plek |
|---|---|---|
| **Globaal** | Inlogscherm op naam + wachtwoord, wachtwoord vergeten, herstel, Admin-login, "Dit is de huis-iPad" | Ongewijzigd (`login-gate` in `settings.js`) |
| **Globaal** | Offline-banner, toast-meldingen, modals (`modal-root`) | Ongewijzigd |
| **Mobiel** | Bovenbalk (merknaam, weeklabel, naam-pil) | Ongewijzigd (`phone-header`) |
| **Mobiel** | Openstaande RSVP-kaart (huisactiviteiten) | **Vandaag → Openstaande acties** (direct Ja/Nee) + **Agenda** |
| **Mobiel** | Openstaande ruilverzoeken (goedkeuren/afwijzen/intrekken) | **Vandaag → Openstaande acties** (inkomend) + **Taken → Ruilen** |
| **Mobiel** | Eigen huistaak, checklist, vrijdag-vuilnisnotitie, afvinken (vanaf zondag), ruil terugdraaien | **Taken → Mijn taak** (ook samengevat op **Vandaag → Jouw taak**) |
| **Mobiel** | Knop 12-weken ruilwizard | **Taken → Ruilen** (`Nieuwe ruil starten`) én knop op **Taken → Mijn taak** |
| **Mobiel** | Checker-paneel (voor checker van de week) | **Taken → Mijn taak** |
| **Mobiel** | 12-weken weekrooster van alle huisgenoten (week vooruit/terug) | **Taken → Rooster** |
| **Mobiel** | Alle taakbeschrijvingen | Knop **Alle taakbeschrijvingen** in **Taken → Rooster** (modal), tik op taaknaam in Rooster, en **Meer → Overzichten → Alle taakbeschrijvingen** |
| **Mobiel** | Agenda Maand, Lijst, Datumprikker, RSVP, Activiteit toevoegen/bewerken/verwijderen | **Agenda** (`Maand \| Lijst \| Datumprikker`); eerstvolgende item + bijna-sluitende prikker ook op **Vandaag** |
| **Mobiel** | Snelle `+1` standaardproduct voor jezelf | **Vandaag → Snel turven** (1 tik) én **Turven → Turven** |
| **Mobiel** | Productkiezer (12s reset), voorraadwaarschuwing, 10-min undo, Turven voor huisactiviteit, Voor iemand anders turven, Voorraadkaart + aanvullen | **Turven → Turven** |
| **Mobiel** | Jaaroverzicht | Knop onderaan **Turven → Turven** én **Meer → Overzichten → Jaaroverzicht** |
| **Mobiel** | Bak-tijden (4 soorten, podium, invoeren, Mijn tijden, record-feed) | **Turven → Bak-tijden** |
| **Mobiel** | Anytimers ("Op mij" / "Van mij", toevoegen, inzetten, afronden, annuleren, verwijderen) | **Turven → Anytimers** |
| **Mobiel** | Pushmeldingen, Agenda-link (ICS), Donker/licht thema, Apparaatkeuze | **Meer → Jouw app** |
| **Mobiel** | Ingelogde naam, wachtwoord wijzigen, uitloggen | **Meer → Account** |
| **Mobiel** | Admin-login / Adminpaneel openen | **Meer → Beheer** |
| **Huis-iPad** | Turven (2-koloms dashboard, zijbalk met klok, voorraad, huisactiviteit, jaaroverzicht, 11 tegels + Maandtotaal) | **Turven → Turven** (startscherm, ≥ 48 px navigatie) |
| **Huis-iPad** | Bak-tijden (2×2 podia, feed, cijferblok + "Wie ben je?" + 60s undo) | **Turven → Bak-tijden** |
| **Huis-iPad** | Anytimers (whiteboard 11×11 + "Wie ben je?" + 60s reset) | **Turven → Anytimers** (omgedraaid: kolom = houder, rij = op wie; volledige namen) |
| **Huis-iPad** | Huistaken (weekoverzicht + 2-staps afvinken) | **Huistaken** |
| **Huis-iPad** | Agenda (Maand/Lijst/Datumprikker, activiteit toevoegen via "Wie ben je?") | **Agenda** |
| **Huis-iPad** | Instellingen (apparaatkeuze, donker/licht, admin-login 10 min) | **⚙ Tandwiel rechtsboven** (`aria-label="Instellingen"`) |
| **MacBook** | Alle 12 beheeronderdelen (Overzicht, Huisgenoten, Producten, Correcties, Maandafsluiting, Anytimers, Bak-tijden, Rooster & taken, Ruilen, Huisactiviteiten, Meldingen, Instellingen) | **MacBook zijbalk in 4 groepen**: *Algemeen*, *Turven & huis*, *Rooster & agenda*, *Systeem* |

## Aangepaste tests (Eis A8)
- `tests/r02-anytimers.test.js` (test `'L3/M1 (omgedraaid in r03 A1/A8): ...'`): alleen de richting-verwachtingen van `berekenHuisMatrix` aangepast omdat volgens eis A1/A8 kolommen voortaan de houder zijn en rijen degene op wie de anytimer staat (`rows[i].op` i.p.v. `rows[i].houder`). Er zijn geen tests verwijderd.

## Keuzes die ik maakte
- **Uitvoering in rondes (`r03` = Fase 1):** Alle eisen van onderdeel A (anytimer-fix + omwisseling) en de volledige nieuwe navigatiestructuur van onderdeel B (zonder de Fase 2-schermen) zijn nu gebouwd en getest. Fase 2 (Verjaardagen, Samen eten, Woonkamer, Boodschappen) en Fase 3 (Meldingenlijst, Agenda-filters, Meldingtest) staan uitgewerkt in `docs/r03-3-plan.md` voor `r04` en `r05`.
- **Omwisseling alleen voor `bron = 'admin'` (`sd_anytimers`):** Nieuwe anytimers die ná livegang van r02 door huisgenoten zelf zijn toegevoegd (`telefoon`/`ipad`) staan al in de goede richting. Door in `sd_r03_swap_anytimers_once()` te filteren op `WHERE bron = 'admin'` wisselen alleen de admin-whiteboardrijen en blijven eventuele eigen invoerrijen heel.
- **Verticale namen op iPad-whiteboard vs. horizontale op MacBook:** Op de iPad (1024×768 en 1194×834) staan de 11 kolomkoppen verticaal van onder naar boven zodat alle volledige namen leesbaar naast de `Wie ben je?`-kaart passen zonder horizontaal te scrollen. Op de MacBook (`table-layout: auto`, `min-width: 76px`) staan de volledige namen horizontaal en staan de `32×32 px` `−`/`+`-knoppen onder het getal zonder elkaar te overlappen.
- **5-minuten auto-terugkeer op iPad:** De gedeelde huis-iPad keert na 5 minuten zonder aanraking automatisch terug naar `Turven → Turven` en sluit open modals.

## Testresultaten
- **Build:** geen build-stap (statische `public/` + CommonJS `api/`)
- **Tests (`npm test`):** 57 van 57 groen (`tests/r03-anytimers-omwisseling.test.js`, `tests/r03-sql-migratie.test.js`, `tests/r03-vandaag-logica.test.js`, `tests/r03-navigatie.test.js` + alle bestaande suites)
- **Browsercontrole (Chrome / Webview via lokale mock-server op `http://127.0.0.1:4173`, 0 console-errors):**
  *(Opmerking: `webview_browser` blokkeert `page.evaluate()`, daarom zijn afmetingen gecontroleerd via `page.viewportSize()` en `locator.boundingBox()`.)*
  - **Telefoon 390×844 (donker & licht, ingelogd als Josse):** `body.width = 390` (0 horizontale overflow); onderbalk 5 tabs `52 px` hoog, segmentknoppen `44 px` hoog; Vandaag toont Openstaande acties + `+1 Bier turven` zonder scrollen (`bottom = 507.92 px <= 844 px`); `+1 Bier turven` hoogde maandstand direct op (15 → 16) met inline undo; Kerstdiner RSVP verdween direct na klik op `Ja`; Anytimers toonde `Op mij (1)` (Annabel 1) en `Van mij` = 8; Taken (`Mijn taak | Rooster | Ruilen`) + `Alle taakbeschrijvingen`-modal werkte; Agenda (`Maand | Lijst | Datumprikker`) en Meer (`Instellingen & meer`, 4 groepen, licht thema) geverifieerd.
  - **Huis-iPad 1194×834 (donker & licht) & 1024×768 (donker):** bovenbalkknoppen en tandwiel (`aria-label="Instellingen"`) `48 px` hoog, segmentknoppen `48 px` hoog; op `1024×768` (`htmlBox = 1024×768`) paste `.r02-wb-wrap` en whiteboard-`table` (`543.32 px`) exact zonder horizontale scroll, met alle 11 volledige namen; kolom Josse / rij Annabel = `1`; `"Wie ben je?"` → Josse toonde `Op mij (1)` en `Van mij` = 8; wisselen vanaf Anytimers naar Huistaken, Agenda en Tandwiel liet Anytimers niet hangen.
  - **MacBook 1440×900 (donker & licht, admin):** `htmlBox = 1440×900`; 4 zijbalkgroepen en alle 12 knoppen aanwezig; na CSS-fix alle 11 volledige namen horizontaal (`~93.36 px`/kolom), 0 overlap tussen `+` en `−` (`josse +.right = 734.26 px < laurens -.left = 759.62 px`), normale klik op `+` bij Josse / Annabel wijzigde waarde naar `2` en toonde `"Josse heeft nu 2 anytimers op Annabel"`.
- **Screenshots (`docs/screenshots/r03/`):**
  - `01-mobiel-vandaag-390x844-dark.png`
  - `02-mobiel-vandaag-390x844-light.png`
  - `03-mobiel-taken-390x844-dark.png`
  - `04-mobiel-meer-390x844-light.png`
  - `05-mobiel-anytimers-390x844-dark.png`
  - `06-ipad-turven-1194x834-dark.png`
  - `07-ipad-anytimers-1024x768-dark.png`
  - `08-ipad-anytimers-1194x834-light.png`
  - `09-macbook-anytimers-1440x900-dark.png`
  - `10-macbook-anytimers-1440x900-light.png`

## Gewijzigde en nieuwe bestanden
- `AGENTS.md`, `README.md`
- `public/index.html`, `public/sw.js`, `public/css/style.css`
- `public/js/nav-ui.js`, `public/js/vandaag-logica.js`, `public/js/vandaag.js`
- `public/js/app.js`, `public/js/anytimers-logica.js`, `public/js/anytimers.js`, `public/js/admin.js`, `public/js/huistaken.js`, `public/js/agenda.js`, `public/js/settings.js`, `public/js/push-ui.js`, `public/js/macbook.js`
- `supabase/migration_r03.sql`
- `tests/r02-anytimers.test.js`, `tests/r03-anytimers-omwisseling.test.js`, `tests/r03-sql-migratie.test.js`, `tests/r03-vandaag-logica.test.js`, `tests/r03-navigatie.test.js`
- `docs/r03-3-plan.md`, `docs/r03-4-rapport.md`, `docs/screenshots/r03/*.png`

## Data en migraties
- `supabase/migration_r03.sql` — maakt `sd_r03_swap_anytimers_once()` en wisselt eenmalig `houder_id` en `op_id` om in `sd_anytimers` (`WHERE bron = 'admin'`) en `sd_anytimer_correcties`, beschermd door `sd_instellingen` (`r03_anytimers_richting_omgewisseld`) — **nog niet uitgevoerd op de echte database**.

## Wat niet lukte
- Niets binnen Fase 1 van deze ronde. (In de eerste browserrun blokkeerde een ongeldig nep-JWT-formaat de mobiele mock-login en overlapten de MacBook matrixknoppen op smalle breedte; beide zijn direct opgelost en opnieuw geverifieerd.)

## Kon ik niet (voor Claude Code)
Claude Code probeert deze taken eerst zelf. Pas wat dan nog overblijft, gaat naar Josse.
| Taak | Wat ik probeerde | Waarom het niet lukte | Wat er nodig is |
|---|---|---|---|
| `supabase/migration_r03.sql` uitvoeren op lokale testkopie (2×) en op de echte database | Structuur, idempotentie en omwisseling getest via `tests/r03-sql-migratie.test.js` en `tests/r03-anytimers-omwisseling.test.js` | Geen lokale Postgres/`psql` aanwezig en ik mag niet schrijven op de echte database (`AGENTS.md`) | Claude Code test `migration_r03.sql` 2× op kopie van echte 25 rijen en voert hem uit na controle |
| Branch `r03-navigatie-en-functies` controleren en mergen naar `main` | Alles getest en gepusht op `r03-navigatie-en-functies` | Alleen Claude Code merget naar `main` (`AGENTS.md`; live zetten = `direct mergen`) | Claude Code controleert en merget |
| Vervolgronde `r04` / `r05` opzetten voor Fase 2 & Fase 3 | Fases met exacte eisnummers vastgelegd in `docs/r03-3-plan.md` | Uitvoering was ingesteld op `in rondes` (alleen Fase 1 bouwen in r03) | Claude Code start `r04` voor Fase 2 (`C`, `D`, `E`, `F`, resterende `B`, `H5`) |

## Suggesties (niet gebouwd)
- Tijdens de overgang in **Taken → Ruilen** evt. later een korte tooltip/uitleg bovenin voor huisgenoten die nog gewend zijn aan het losse tabblad `Rooster`.
- Zodra Fase 2 (`Boodschappen`, `Verjaardagen`, `Samen eten`, `Woonkamer reserveren`) erbij komt, direct de Vandaag-kaart voor Boodschappen en de keuzelijst onder `+ Toevoegen` in Agenda aankoppelen op de al voorbereide structuur.
