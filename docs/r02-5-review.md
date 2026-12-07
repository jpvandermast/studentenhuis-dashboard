# Review ronde 02: fixes, agenda voor iedereen, voorraad aan/uit, Anytimers en Bak-tijden

## Controle 1 — 7 december 2026
**Oordeel:** goedgekeurd na eigen fixes (migratie uitgevoerd, wacht op preview)
**Branch:** `r02-uitbreiding` · gecontroleerd tot commit `ada8788`

### In het kort (voor Josse)
Antigravity heeft deze grote ronde goed gebouwd: alle onderdelen zijn er en werken. Ik heb de database-migratie op een lokale kopie van de database twee keer gedraaid en ruim 70 rechtencontroles gedaan (maker, andere huisgenoot, admin, niet ingelogd, iPad): allemaal goed. Daarna heb ik de app lokaal als telefoon, iPad en MacBook doorgeklikt. Ik vond twee fouten en heb die zelf opgelost: op de iPad bleef het Anytimers- of Bak-tijden-scherm bovenaan staan als je naar Agenda/Huistaken/Instellingen ging, en de iPad-podia waren te klein om van een afstand te lezen. Na jouw akkoord heb ik de migratie op de echte database gedraaid (twee keer, zonder fouten). Je kunt nu de preview testen.

### Eisen
Getest = lokaal gedraaid (app + lokale Postgres/PostgREST met de echte migraties van `main` + `migration_r02.sql`, nep-inlog als admin, huisgenoot en tweede huisgenoot). Code = alleen in de code gecontroleerd.

| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| A1 | ok (code + layout) | `style.css` `--sd-safe-top`, `phone-header top`, `app-root padding-top` | Echte notch kan alleen op de iPhone; nakijken op de preview |
| A2 | ok (code + layout) | `.phone-bottom-nav` padding met `--sd-safe-bottom`, `app-root` padding-bottom | idem |
| A3 | ok | regels alleen onder `body.device-mobiel`; login/modal gebruiken safe-area (0 op iPad/Mac) | `theme-color` is nu gelijk aan de kopkleur (klein, bewust) |
| B1 | ok | `utils.js` `ICONS.beer`, `index.html`; theekopje-pad komt niet meer voor | getest mobiel + iPad |
| C1 | ok (getest) | `product-keuze.js`, `app.js` | knop en hint wisselen in < 1 ms naar het nieuwe product |
| C2 | ok | rapport legt oorzaak uit (mobiele DOM werd pas na de 12s-reset bijgewerkt) | |
| C3 | ok (getest) | 4 actieve producten lokaal | |
| C4 | ok | `tests/r02-product-keuze.test.js` | |
| C5 | ok | idem, groen | |
| D1 | ok (getest) | `sd_admin_set_voorraad_bijhouden`, schakelaar in Producten | huisgenoot/anon geweigerd, ook direct schrijven via RLS |
| D2 | ok (getest) | migratie zet `false`; `sd_get_dashboard_state.voorraad_bijhouden=false` | |
| D3 | ok (getest) | mobiel/iPad/Mac tonen geen voorraad; `api/` heeft geen voorraadmeldingen | zijbalktekst bleef na uitzetten hangen → zelf opgelost |
| D4 | ok (getest) | turven en undo bij uit: voorraad blijft 10 | ook turven op product met voorraad 0 |
| D5 | ok (getest) | aanzetten → aftrek werkt weer, waarschuwing getoond | |
| D6 | ok | geen voorraadcode/-tabellen verwijderd (diff) | |
| D7 | ok | `tests/r02-voorraad-toggle.test.js` + 44/44 groen | |
| E1 | ok (getest) | knop "+ Activiteit toevoegen" mobiel | |
| E2 | ok (getest) | zelfde velden als admin incl. omschrijving en "Voor wie"; titel > 80 en geen datum geweigerd | |
| E3 | ok (getest) | `sd_save_activiteit`/`sd_delete_activiteit`: andere huisgenoot en niet-ingelogd krijgen "Alleen de maker of de admin mag dit."; knoppen alleen bij maker | |
| E4 | ok (getest) | melding naar alle genodigden behalve maker (client én `api/notifications/event.js`) | echte route niet aangeroepen (lokaal onderschept) |
| E5 | ok (getest) | turven voor activiteit van huisgenoot werkt, verwijderen na turven geweigerd zoals bij admin | |
| E6 | ok (getest) | `sd_admin_save_activiteit` (oud) werkt nog | |
| E7/L6 | ok (getest) | iPad: knop → "Wie ben je?" → formulier; `sd_ipad_create_activiteit` weigert inactieve maker | |
| E8 | ok | `tests/r02-agenda-rechten.test.js` + mijn SQL-rechtentests | |
| F1 | ok (getest) | veld `type=email`, zelfde regex in browser en server, leeg mag | |
| G1 | ok | `grep -i sophie` → alleen "Aimee ↔ Sophie" in de rooster-ruil | |
| G2 | ok | `.env.example` `MAIL_TO=` | |
| H1 | ok (getest) | segmentbalk 390 px, onderbalk 5 tabs | |
| H2 | ok (getest) | `sd_turf_subtab_v1` in localStorage met try/catch; blijft na herladen | |
| H3/L1 | ok (getest) | iPad-subbalk, topbar 4 pagina's | |
| I1–I5 | ok (getest) | erbij, inzetten, "Ingezet, nog af te ronden", afronden, annuleren | |
| I6 | ok (getest) | ander/niet-ingelogd geweigerd met duidelijke tekst; RLS blokkeert direct schrijven | |
| I7 | ok (getest) | geen enkele `/api`-aanroep bij anytimer-acties | |
| I8 | ok | status `afgerond` + `afgerond_op` blijft staan | |
| I9 | ok (getest) | keuzelijst zonder jezelf en zonder inactieven; admin kan nog op inactieve | |
| I10 | code | fouten lopen via `showToast`, server doet alles in één functie (niets half) | |
| J1–J5 | ok (getest) | 4 soorten, min+sec-velden, 70 s geweigerd, tienden, `0:48,2` / `3,4 s` | |
| J6 | ok (getest) | alleen invoerder/admin; zacht verwijderen | |
| J7 | ok (getest) | "Mijn tijden" per soort | |
| J8/J9 | code + getest | geen meldingen | |
| K1–K5 | ok (getest + tests) | podium, "Nog geen tijden", feed met "was … (naam)", "Eerste record" | |
| L2 | ok (getest) | naam-tegels 60 px hoog | |
| L3 | ok (getest) | whiteboard past bij 11 huisgenoten op 1024×768 zonder scrollen; 60 s/Klaar terug | **fout gevonden:** bleef zichtbaar op andere iPad-pagina's → zelf opgelost |
| L4 | deels → zelf opgelost | podia waren klein (14 px namen) | vergroot naar 21–26 px; past nog op 1194×834 |
| L5 | ok (getest) | 60 s-balk "Laatste tijd … Ongedaan maken"; server weigert telefoon-tijd en > 60 s | |
| L7 | ok (getest) | iPad-RPC's weigeren inactieve, jezelf, andermans anytimer; bron `ipad` | |
| L8/Z3 | ok (getest) | 1194×834, 1024×768, 834×1194 en 390×844: geen horizontaal scrollen | |
| M1–M2 | ok (getest) | matrix met −/+, correctielog (2 regels), alleen admin | |
| M3–M6 | ok (getest) | soort toevoegen, dubbele naam/31 tekens geweigerd, verbergen/herstellen, volgorde, tijden verwijderen | |
| Z1 | ok (getest) | lokaal: migraties van `main` + r02 twee keer, 0 fouten; alle 38 bestaande functies bestaan nog met dezelfde parameters (geen dubbele overloads); vervangen turf-functies vergeleken met live-definities: alleen de voorraad-voorwaarde erbij | live uitgevoerd 7 dec (2×, 0 fouten): 61 sd_-functies, geen dubbele, 4 soorten, voorraad = false, RLS aan op alle 5 nieuwe tabellen |
| Z2 | ok | 44/44 groen; logica in losse Node-bestanden | |
| Z4 | ok | al mijn tests lokaal; niets geschreven in de echte database | |

### Gevonden problemen
| # | Ernst | Wat | Waar | Afhandeling |
|---|---|---|---|---|
| 1 | middel | iPad: Bak-tijden/Anytimers-scherm bleef bovenaan staan op Agenda, Huistaken en Instellingen (element had ook klasse `ipad-page-root`) | `public/css/style.css` | zelf opgelost (`36645eb`) |
| 2 | laag | iPad-podia te klein voor "groot en leesbaar van een afstand" (L4) | `public/css/style.css` | zelf opgelost (`36645eb`) |
| 3 | laag | na voorraad uitzetten bleef zijbalk "Producten & voorraad" tonen tot herladen (D3) | `public/js/admin.js` | zelf opgelost (`ada8788`) |
| 4 | laag | mobiel Bak-tijden: secondenveld wordt na opslaan niet leeggemaakt; label "Minuten" plakt tegen de keuzelijst erboven | `public/js/bak-tijden.js` | laten staan (cosmetisch), suggestie |
| 5 | laag | nieuwe huisgenoot met e-mailadres dat al bij een ander hoort: huisgenoot wordt wel aangemaakt, e-mail niet (foutmelding) | `public/js/admin.js` | laten staan; komt zelden voor |

### Controles
- Build: geen build-stap · Lint/typecheck: niet aanwezig · Tests: 44/44 · E2E: niet aanwezig; vervangen door lokale browsercontrole
- Geheimen: geen nieuwe; `.env.example` zonder echte waarden; alleen de bestaande publieke anon-sleutel in `config.js`
- Supabase: alles `sd_`, RLS aan op 5 nieuwe tabellen, schrijven alleen via `SECURITY DEFINER`-functies met `search_path`, admin-functies alleen voor `authenticated`. Bekend en aanvaard: iPad-functies zijn zonder login aan te roepen (zelfde als `sd_add_turf`)
- Console-errors: geen van de app zelf (alleen realtime/service worker van mijn testopstelling)
- Scope: kleine extra's die passen bij de eisen: `theme-color` gelijk aan de kopkleur, beter contrast `.btn-danger` in licht thema, ontbrekende `datumprikker.js` in de offline-cache. Geen ongevraagde functies
- Aangepaste tests: geen bestaande tests aangepast of verwijderd
- Niet gecommit: `docs/_vervallen/` en `supabase/.temp/` stonden al los in de map (niet van deze ronde)

### Klopte het rapport?
Grotendeels. Het rapport zei "alle iPad-schermen getest", maar de fout dat Anytimers/Bak-tijden op andere iPad-pagina's bleef hangen is gemist (er is waarschijnlijk niet van tab gewisseld). De rest klopte met wat ik vond.

### Live zetten
Eerst preview (volgens de eisen). `supabase/migration_r02.sql` is na akkoord van Josse op 7 december twee keer op de echte database gedraaid, zonder fouten. Security-advisor: geen nieuwe soorten meldingen. De r02-functies staan net als alle bestaande `sd_`-functies in de waarschuwing "security definer uitvoerbaar door anon/authenticated" (Supabase geeft standaard rechten); de admin-functies controleren zelf `sd_is_admin()` (getest). Rooktest preview (iPad, niet ingelogd, alleen lezen): Bak-tijden en Anytimers laden vanuit de echte database, 0 console-errors. Niet gemerged: wacht op akkoord van Josse na de preview.
Preview: https://studentenhuis-dashboard-git-r02-uitbreiding-jpvandermast.vercel.app/


## Fixronde 1 — 7 december 2026
**Oordeel:** F1 t/m F4 uitgevoerd, wacht op nieuwe test op de iPhone-preview
**Branch:** `r02-uitbreiding` · bron: `docs/r02-6-fix-opdracht-1.md` (bevindingen van Josse op de iPhone). Niet gemerged, geen productie-deploy.

### In het kort (voor Josse)
De pop-ups op de telefoon waren te hoog voor het echte iPhone-scherm: de bovenkant met Sluiten verdween onder de notch. Nu past de pop-up in het zichtbare scherm en begint hij onder de notch, met een vaste kop. De pagina erachter blijft stilstaan terwijl een pop-up open staat. Het haperende scrollen kwam doordat de hele pagina een eigen scroll-vak was; dat is losgehaald. Nieuw: bij Anytimers staat nu bovenaan een blok "Op mij" (wie heeft een anytimer op jou, met aantal) en daaronder "Van mij".

### Eisen
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| F1 | ok (browser 390x844 + code) | `style.css` `@media (max-width: 820px)`: backdrop `100dvh` + `padding-top: var(--sd-safe-top)`, dialog `max-height: calc(100dvh - safe-top - 8px)`; `.modal-header` sticky/vast | Alle modals gaan via `openModal()` en hebben `.modal-header`. De echte notch kan alleen op de iPhone: nakijken op preview |
| F2 | ok (browser 390x844) | lang formulier: kop op y=9, body scrolt, laatste knop "Opslaan" bereikbaar (onderkant 826 van 844); `body.sd-modal-open` vergrendelt de pagina; `overscroll-behavior: contain` | `app.js` `openModal`/`closeModal` zetten de klasse |
| F3 | ok (code), gedrag alleen echt te zien op iPhone | `body.device-mobiel` en `html:has(body.device-mobiel)`: `overflow-x: clip` i.p.v. `hidden` (zorgde voor geneste scroll-container) en `height: auto`; app-shell had al `100dvh` en onderbalk-padding `74px + safe-bottom` | Nakijken op preview |
| F4 | ok (getest + unit-test) | `anytimers-logica.js` `berekenOpMij`, `anytimers.js` blok "Op mij (n)" en "Van mij"; test `r02-anytimers.test.js`; geen nieuwe migratie of RPC | iPad: na tikken op een naam zie je hetzelfde voor die persoon. Aantallen komen uit dezelfde data als de matrix in Admin |

### Controles
- Tests: 45/45 groen (1 nieuwe test, geen bestaande aangepast) · Build/lint: niet aanwezig
- Alleen `public/css/style.css`, `public/js/app.js`, `public/js/anytimers.js`, `public/js/anytimers-logica.js` en de test geraakt; iPad- en MacBook-opmaak ongewijzigd
- Geen screenshots in `docs/screenshots/r02/` toegevoegd: de browsercontrole is gedaan met een meting, niet met een opgeslagen beeld
- Niet gecommit (al eerder los): `docs/_vervallen/`, `supabase/.temp/`

### Opnieuw testen
Preview: https://studentenhuis-dashboard-git-r02-uitbreiding-jpvandermast.vercel.app/ (iPhone, Safari). Controleer: Agenda "+ Activiteit toevoegen" (Sluiten zichtbaar en werkt, formulier tot onderaan scrolbaar), Anytimer toevoegen, Bak-tijd invoeren, scrollen op alle hoofdpagina's tot het laatste item, en Anytimers "Op mij" / "Van mij" (klopt met Admin → Anytimers).
