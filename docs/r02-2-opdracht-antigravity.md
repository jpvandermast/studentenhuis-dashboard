# Opdracht voor Antigravity: ronde 02 (alles in één keer)

Je bent mijn ontwerper, architect en ontwikkelaar. Ik heb beschreven wát ik wil. Het uitdenkwerk is voor jou. Leg je keuzes kort uit in gewoon Nederlands; ik ben geen ervaren programmeur.

## Lees eerst
1. `AGENTS.md`
2. `docs/r02-1-eisen.md`: **dit is de maatstaf.** Bij twijfel gaat dit voor. Lees het helemaal.
3. `docs/r01-4-rapport.md` en `docs/r01-5-review.md` (wat er in ronde 01 is gebouwd en wat de controle vond; het patroon van de RPC's met rechtencontrole).
4. `docs/bronnen/anytimers-whiteboard.jpg`: foto van het whiteboard waarop de anytimers nu staan. Alleen ter uitleg van het idee; je vult **geen** aantallen in.
5. `README.md` en de code in `public/` (vooral `index.html`, `css/style.css`, `js/app.js`, `js/admin.js`, `js/agenda.js`, `js/voorraad.js`, `js/settings.js`, `js/api.js`), `api/` en `supabase/` (vooral `schema.sql`, `migration_r01.sql`).

## Uitgangspunten
- Werk op een **nieuwe branch `r02-uitbreiding`** vanaf de laatste `main`. Niet mergen naar `main`, geen force-push, geen productie-deploy. Claude Code controleert en merget, pas nadat ik de preview heb goedgekeurd.
- Bouw voort op de bestaande code, stijl en data. **De app staat al op de telefoons van 11 mensen**: wat werkt moet blijven werken.
- Supabase is gedeeld met mijn studiewebsite: alleen `sd_`, migratie additief en idempotent in `supabase/migration_r02.sql`, RLS aan op elke tabel, geen Auth-instellingen of andere tabellen aanraken. **Achterwaarts compatibel:** de oude code op `main` blijft na de migratie ongewijzigd werken (zelfde functienamen, parameters en teruggegeven velden bij vervangen functies; geen kolommen of functies verwijderen of hernoemen). Voer de migratie niet uit op de echte database; Claude Code doet dat na de controle.
- Geen geheimen in de repo. Geen echt e-mailadres in `.env.example`.
- **Ik ben er niet bij.** Stel geen vragen en wacht nergens op. Probeer alles eerst zelf; wat echt niet lukt, zet je onder "Kon ik niet" in het rapport en je gaat door. Probeer een probleem maximaal drie keer.
- Commit en push de branch na elke afgeronde stap. Verstuur geen echte meldingen of mails. Maak geen blijvende testgegevens in de echte database.
- **Dit is een grote ronde.** Werk de onderdelen hieronder in volgorde af. Rond elk onderdeel helemaal af (testen, committen, rapportregels) voordat je aan het volgende begint, en lees aan het begin van elk onderdeel de bijbehorende eisen opnieuw. Zo drijf je niet af.
- Namen op het whiteboard zijn afkortingen: Jes = Jesse, Lar = Lars, Lau = Laurens, Eli = Eline, Jos = Josse, Aim = Aimee, Mel = Melchior, Bas = Bastiaan, Dag = Dagmar, Sop = Sophie, Ann = Annabel. In de app gebruik je altijd de echte namen uit `sd_huisgenoten`.

## Wat je bouwt

### Onderdeel 1: Schermranden, icoon en productwissel (eisen A, B, C)
- Viewport heeft al `viewport-fit=cover`. Controleer meta-tags en `manifest.json` (statusbalkstijl voor de geïnstalleerde app) en de CSS rond `.phone-bottom-nav` (`css/style.css` rond regel 2140) en de padding onderaan de pagina. Waarschijnlijk telt de veilige ruimte onderaan twee keer mee (balk én pagina), waardoor een lege strook ontstaat. Bovenkant: `env(safe-area-inset-top)` op de mobiele paginacontainer, niet per scherm.
- Eén nieuw biertje-SVG-icoon, zelfde stijl als de andere iconen (24×24 viewBox, `stroke-width="1.9"`), voor de mobiele onderbalk én de iPad-zijbalk.
- Productwissel: zoek eerst de echte oorzaak en meet vóór en na. Zet de keuzelogica (selecteren, terugspringen na `PRODUCT_RESET_MS`, nieuw product) in een klein los bestand dat in Node te testen is, en schrijf er tests voor.

### Onderdeel 2: Voorraad aan of uit (eisen D)
- Instelling in de database, standaard **uit**; lees hem mee in de state die de app bij het openen en bij realtime-updates ophaalt, zodat een wissel binnen enkele seconden zichtbaar is zonder app opnieuw te installeren.
- Voorraadcode blijft staan; verberg alleen. Zoek op `voorraad` in `public/js/*.js`, `public/index.html`, `api/` (cron, meldingen) en de RPC's die voorraad aftrekken (turven, ongedaan maken, huisactiviteit-turf, maandafsluiting). Bij uit mag **geen** voorraadfout optreden en mag de voorraad niet veranderen. Houd rekening met oude telefoons: de server (RPC) beslist.

### Onderdeel 3: Agenda voor iedereen, e-mailveld, fiscus (eisen E1–E6, E8, F, G)
- Neem de bestaande huisactiviteit (`sd_activiteiten`, `admin.js` rond "Nieuwe huisactiviteit toevoegen", `sd_admin_save_activiteit` in `migration_r01.sql`) als basis. Maak een functie voor gewone ingelogde huisgenoten die de maker opslaat en dezelfde controles doet als de admin-functie. Wijzigen/verwijderen: alleen de maker of de admin. Meldingen via `api/_notify-channel.js` alleen aan de uitgenodigden, zonder de maker.
- Het e-mailveld hergebruikt `adminSetHuisgenootEmail`. Pas bij de fiscus alleen de tekst in de admin aan; verander niets aan de mailtekst of ontvanger in `api/monthly-close.js` (het adres komt uit `MAIL_TO` in Vercel).

### Onderdeel 4: Database en logica voor Anytimers en Bak-tijden (eisen I, J, K, L7, M, Z1–Z2)
- Alles in `supabase/migration_r02.sql` (samen met onderdelen 2 en 3). Maak de vier standaardsoorten (Rietbak, Glas, Ice fles, Wijnfles) idempotent aan.
- Twee soorten RPC's: **telefoon** (controleert de ingelogde huisgenoot via het bestaande patroon, bij admin-acties de admin) en **iPad** (zonder login, met huisgenoot-id, zoals `sd_add_turf`, met strenge invoercontrole en bron `ipad`). Duidelijke Nederlandse foutteksten.
- Zet de rekenregels in kleine losse bestanden in `public/js/` die in Node te testen zijn: tijd inlezen en opmaken (tienden van seconden, `m:ss,t`), podium (één plek per persoon, gelijke tijd: eerst gezette bovenaan), recorddetectie (strikt sneller; eerste tijd = "Eerste record"; na verwijderen opnieuw bepalen). Schrijf er tests voor in `tests/`. Records mogen in de database of in de client worden afgeleid; kies de eenvoudigste manier die K4 goed laat werken.

### Onderdeel 5: Telefoon, Turven met drie keuzes, Anytimers en Bak-tijden (eisen H1–H2, I, J, K, E1–E2)
- Compacte keuzebalk bovenaan de mobiele turfpagina: Turven | Bak-tijden | Anytimers. De bestaande turfpagina blijft de standaard; onthoud de keuze op het apparaat (`try/catch`). De onderbalk blijft op 5 tabs.
- Anytimers en Bak-tijden precies volgens de eisen (geen emoji, geen melding, geen banner of confetti).
- Knop "Activiteit toevoegen" in de mobiele agenda.

### Onderdeel 6: Huis-iPad (eisen H3, L, E7)
- Dezelfde keuzebalk bovenaan de iPad-pagina Turven; de zijbalk blijft op 4 pagina's. Hergebruik de turftegels voor "Wie ben je?" (grote aanraakdoelen, geen wachtwoord).
- **Anytimers op de iPad:** links een alleen-lezen overzicht van het hele huis (houders als rijen, "op wie" als kolommen) als digitaal whiteboard; rechts of eronder "Mijn anytimers" na het kiezen van je naam; na 60 seconden zonder aanraking of "Klaar" terug naar het overzicht.
- **Bak-tijden op de iPad:** vier grote podia en de record-feed; grote knop "Tijd invoeren" met soort-tegels, naam-tegels en grote cijfertoetsen; 60 seconden ongedaan maken na opslaan (zoals de turf-herstelbalk).
- **Agenda op de iPad:** "Activiteit toevoegen" met eerst "Wie ben je?"; wijzigen/verwijderen alleen door de admin.
- Test liggend 1194×834 en 1024×768 en staand 834×1194. De iPad-admin-sessie van 10 minuten blijft zoals nu.

### Onderdeel 7: Admin op de MacBook (eisen M)
- Tabblad **Anytimers**: tabel houder × op wie met aanpasbare aantallen (+/− en getal invoeren), correcties vastgelegd.
- Tabblad **Bak-tijden**: soorten toevoegen (naam + invoertype), verbergen met bevestiging, herstellen, volgorde wijzigen; tijden verwijderen.

### Onderdeel 8: Afwerking
- Elk nieuw of gewijzigd scherm op 390×844, 430×932, de iPad-formaten en de MacBook-admin. 0 console-errors, geen horizontale scroll. Controleer dat de veilige ruimte uit onderdeel 1 intact blijft op alle nieuwe schermen.

## Niet doen
- Niets bouwen wat niet in de eisen staat (ideeën → "Suggesties" in het rapport), zoals persoonlijke records, een maandklassement of een overzicht van anytimers die anderen op mij hebben op de telefoon.
- Geen aantallen van het whiteboard invullen.
- Geen pushmeldingen of mails voor anytimers of bak-tijden.
- Geen tests aanpassen of verwijderen om ze groen te krijgen.
- Voorraadcode, -tabellen en -gegevens niet verwijderen. Geen Auth- of Vercel-instellingen wijzigen. Cron niet aanzetten.

## Testen
- `npm test` groen (bestaande tests plus nieuwe voor productkeuze, voorraad aan/uit, rechten, tijden, podium, records en anytimer-regels).
- Browser-agent: elk nieuw of gewijzigd scherm op de formaten hierboven; screenshots in `docs/screenshots/r02/`.
- Test op de Vercel-preview van je branch, niet op productie.

## Afronden
1. Eerst je plan in `docs/r02-3-plan.md`, daarna zonder wachten doorbouwen.
2. `docs/r02-4-rapport.md` bijhouden volgens de skill app-bouwen (per eis + "Kon ik niet" + "Suggesties").
3. `README.md` bijwerken (status: ronde 02 klaar voor controle).
4. Eindigen met de korte prompt voor Claude Code.
