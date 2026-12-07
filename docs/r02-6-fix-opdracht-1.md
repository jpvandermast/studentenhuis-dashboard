# Fix-opdracht 1 (ronde 02): bevindingen uit de preview-test op de iPhone

*Voor Claude Code (skill app-controleren). Opgesteld met Josse in Claude chat, 7 dec 2026.*
*Dit is de eerste fixronde van ronde 02. Daarna opnieuw testen op de preview; pas dan "merge ronde 02".*

## Wat Josse op zijn iPhone (Safari, preview-URL) zag
1. **Pop-ups worden bovenaan afgekapt.** Voorbeeld: Agenda -> "+ Activiteit toevoegen". De titelbalk met de **Sluiten**-knop zit onder de notch/Dynamic Island en is niet aan te tikken. Het formulier is dus niet te sluiten. (Zie screenshot: het formulier begint direct bij "Titel", de kop is weg.) Geldt waarschijnlijk voor alle modals op telefoon.
2. **Scrollen is hakkelig/"klef"** op de telefoon en niet de hele pagina is bereikbaar. Alles moet zichtbaar en soepel scrolbaar zijn, ook de onderkant van lange formulieren en lijsten.
3. **Nieuw: "wie heeft een anytimer op mij?"** Een overzicht per persoon van alle anytimers die anderen op hem/haar hebben (en liefst ook andersom: wie heb ik zelf een anytimer op).

Wat al goed is (niet aanraken): lege balk onderaan is weg, bierglas-icoon, wisselen tussen Bier en Apple Bandit, Agenda-ICS-link, de rest van Anytimers/Bak-tijden.

## Eisen (afvinkbaar)
- [ ] **F1** Op iPhone (390x844, met notch) is bij **elke** modal/pop-up de kop met titel en **Sluiten**-knop volledig zichtbaar en aantikbaar, ook als de inhoud lang is. *Klaar als:* Agenda "+ Activiteit toevoegen", Anytimer toevoegen, Bak-tijd invoeren en alle andere modals tonen bovenaan een zichtbare Sluiten-knop onder de notch.
- [ ] **F2** Het modal-lichaam scrolt soepel binnen de pop-up tot en met het laatste veld/de knop (geen afgekapte onderkant). De pagina erachter scrolt niet mee. *Klaar als:* het formulier onderaan ("Omschrijving", "Opslaan") is bereikbaar en de scroll voelt vloeiend.
- [ ] **F3** Hoofdpagina's op telefoon (Turven, Bak-tijden, Anytimers, Agenda, Taken, Instellingen) scrollen soepel (geen haperen/vastlopen), en de hele inhoud is bereikbaar boven de onderbalk. *Klaar als:* je bij elke pagina tot het laatste item kunt scrollen zonder dat het onder de onderbalk of de notch verdwijnt.
- [ ] **F4** Overzicht anytimers per persoon (telefoon + iPad + MacBook-admin leesbaar): onder de Anytimers-tab een duidelijk blok **"Op mij"** (wie heeft een anytimer op mij, met aantal per persoon) en **"Van mij"** (op wie heb ik er een). Op de iPad na het tikken op een naam hetzelfde voor die persoon. *Klaar als:* de aantallen kloppen met de matrix in Admin -> Anytimers.

## Aanwijzingen voor de oplossing (kies zelf de beste aanpak)
- Bottom-sheet modal (`@media (max-width: 820px)` in `public/css/*.css`, rond `.modal-backdrop` / `.modal-dialog`) gebruikt `max-height: 94vh`. Op iPhone is `vh` hoger dan het echt zichtbare scherm; de sheet is `align-items: flex-end`, dus de bovenkant (kop + Sluiten) valt weg. Probeer `dvh` (met `vh` als fallback), een `max-height` die `env(safe-area-inset-top)` meeneemt, en `.modal-header` die altijd zichtbaar blijft (alleen `.modal-body` scrolt).
- Controleer `overscroll-behavior: contain` op `.modal-body`, en `body` vergrendelen als een modal open staat. Let op geneste scroll-containers en `-webkit-overflow-scrolling` (haperen ontstaat vaak door meerdere `overflow-y: auto` ineen, of `100vh` op de shell). Gebruik `100dvh` voor de app-shell op telefoon.
- Laat de iPad-weergave en de MacBook-weergave ongewijzigd, behalve F4.
- Voor F4: gebruik bestaande data/RPC's van Anytimers (geen nieuwe migratie als het zonder kan; anders additief en idempotent, alleen `sd_`).

## Niet doen
- Geen andere functies toevoegen. Geen productie-deploy, geen merge naar `main` in deze fixronde.
- Geen echte meldingen versturen bij testen.

## Testen
- Build/tests groen. Browser met iPhone-formaat (390x844) met notch-simulatie waar mogelijk; screenshots in `docs/screenshots/r02/`.
- Schrijf een kort hoofdstuk "Fixronde 1" in `docs/r02-5-review.md`.
- Push naar branch `r02-uitbreiding` zodat de preview vernieuwt; zeg Josse welke preview-URL hij opnieuw moet testen.
