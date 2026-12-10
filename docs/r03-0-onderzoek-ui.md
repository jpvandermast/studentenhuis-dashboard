# r03-0 · Onderzoek: de beste indeling en UI voor de huisapp van Huize Simba

**Datum:** 10 december 2026 · **Auteur:** Antigravity (Gemini 4 Neon) · **Voor:** Josse (basis voor `r03-1-eisen.md`)
**Reikwijdte:** Alleen onderzoek en advies; geen code gewijzigd. Alle bestaande functies zijn gecontroleerd in `public/` (`index.html`, `js/*.js`, `css/style.css`) en `docs/r01-4-rapport.md` en `docs/r02-4-rapport.md`.

---

## 1. Samenvatting en aanbeveling

**Aanbeveling:** Kies per apparaat de indeling die past bij hoe het gebruikt wordt, in plaats van één mal op alle schermen te leggen **(d)**.
- **Telefoon (Mobiel):** Onderbalk met **5 vaste hoofdtabs**: **Vandaag** (nieuw, compact actiescherm met snelle `+1`-turfknop en openstaande acties), **Turven**, **Taken**, **Agenda** en **Meer** — waarbij `Mijn taak` en `Rooster` samengaan onder **Taken**, en **maximaal 3 subtabs** per onderdeel in een segmentbalk staan. *Alternatief als je het nog simpeler wilt:* **4 hoofdtabs zonder Vandaag** (`Turven`, `Taken`, `Agenda`, `Meer`), waarmee je een 5e plek vrijhoudt voor een toekomstig nieuw hoofddomein.
- **Huis-iPad:** **Geen** persoonlijk Vandaag-scherm (op de iPad is niemand ingelogd). Houd de **4 hoofdonderdelen** in de bovenbalk (`Turven` als startscherm, `Huistaken`, `Agenda`, en `Instellingen` als compact tandwiel rechts), met **grotere tikdoelen** (minimaal 48–52 px in plaats van nu 40 px).
- **MacBook (Admin):** Behoud de **vaste linker zijbalk**, maar groepeer de 12 platte knoppen in **4 duidelijke groepen** met korte kopjes (*Algemeen*, *Turven & huis*, *Rooster & agenda*, *Systeem*).
- **Kernreden:** Onderzoek laat zien dat verborgen navigatie (hamburgermenu) de vindbaarheid bijna halveert [1], dat 3 tot 5 vaste onderbalk-tabs op mobiel het snelst en ergonomisch het beste werken [2][3][5], en dat strakke regels voor subtabs en overloop (`Meer`) voorkomen dat nieuwe functies tot een wirwar leiden.

---

## 2. Inventaris van de huidige app

Gecontroleerd in `public/index.html`, `app.js`, `huistaken.js`, `agenda.js`, `datumprikker.js`, `anytimers.js`, `bak-tijden.js`, `settings.js`, `macbook.js` en `admin.js`.

### Globale onderdelen (overal)
- **Inlogscherm (`login-gate`):** Kiezen op naam + wachtwoord, wachtwoord vergeten (herstelmail), wachtwoord-herstel (`PASSWORD_RECOVERY`), "Admin login (MacBook)", "Dit is de huis-iPad" (eenmalige admin-setup).
- **Status & feedback:** Offline-/synchronisatiebalk bovenaan (alleen bij offline/wachtrij), toast-meldingen, herbruikbare pop-up (`modal-root`).

### Huidige schermen en functies per weergave

| Weergave | Huidige plek (hoofd → sub) | Functies die daar nu staan | Wie gebruikt het | Verwachte frequentie |
|---|---|---|---|---|
| **Mobiel** | Bovenbalk | Merknaam, weeklabel, naam-pil ingelogde huisgenoot | Alle 11 | Altijd zichtbaar |
| **Mobiel** | Tab 1: **Mijn taak** | Openstaande RSVP-kaart (activiteiten), open ruilverzoeken (goedkeuren/afwijzen/intrekken), eigen huistaak + checklist + vrijdag-vuilnisnotitie, afvinken (vanaf zondag), ruil terugdraaien, knop 12-weken ruilwizard, checker-paneel (voor checker van de week) | Alle 11 (checker 1 p.w.) | 1–3× per week |
| **Mobiel** | Tab 2: **Rooster** → *Weekrooster* / *Alle beschrijvingen* | 12-weken rooster van alle huisgenoten (week vooruit/terug) + volledige uitleg van alle huistaken | Alle 11 | 1× per week / bij ruil |
| **Mobiel** | Tab 3: **Agenda** → *Maand* / *Lijst* / *Datumprikker* | Maandkalender + daglijst (huisactiviteiten + eigen huistaken 60 dgn), lijst alle komende activiteiten, RSVP Ja/Nee, knop "Activiteit toevoegen" (+ bewerken/verwijderen door maker/admin), Datumprikker (aanmaken, stemmen, matrix, datum kiezen → agenda) | Alle 11 | Enkele keren per week |
| **Mobiel** | Tab 4: **Turven** → *Turven* | Voorraad-waarschuwingsbanner (indien aan), productkiezer (12s reset), eigen turfkaart + `+1`-knop, 10-min undo-balk, knop "Turven voor huisactiviteit" (modal met 05:00-venster), uitklapbare lijst "Voor iemand anders turven", voorraadkaart + aanvullen-modal (indien aan), maandtotaal + knop "Jaaroverzicht" (modal) | Alle 11 | **Dagelijks / meerdere keren per dag** |
| **Mobiel** | Tab 4: **Turven** → *Bak-tijden* | 4 soorten, visueel podium (#2/#1/#3), eigen tijd invoeren, "Mijn tijden" + verwijderen, record-feed (laatste 20) | Alle 11 | Enkele keren per week |
| **Mobiel** | Tab 4: **Turven** → *Anytimers* | Overzicht "Op mij" / "Van mij", inzetten, afronden, annuleren, verwijderen | Alle 11 | Enkele keren per week |
| **Mobiel** | Tab 5: **Instellingen** | Apparaatkeuze (Mobiel/iPad/MacBook), donker/licht vinkje, pushmeldingen aan/uit, persoonlijke agenda-link (ICS Apple/Google), account (wachtwoord wijzigen, uitloggen), admin-login/paneel | Alle 11 (admin voor beheer) | Zelden (1× per maand of eenmalig) |
| **Huis-iPad** | Bovenbalk 1: **Turven** → *Turven* | 2-koloms dashboard: linker zijbalk (klok/datum/maand, verbindingsstatus, voorraad-widget indien aan, "Turven voor huisactiviteit", "Jaaroverzicht") + rechts productkiezer, undo-balk, 11 grote naamtegels + 12e Maandtotaal-tegel | Alle 11 + gasten (gedeeld) | **Dagelijks / zeer vaak** |
| **Huis-iPad** | Bovenbalk 1: **Turven** → *Bak-tijden* | 2×2 podia, record-feed, groot numeriek invoerscherm + "Wie ben je?" + 60s undo | Alle 11 (gedeeld) | Enkele keren per week |
| **Huis-iPad** | Bovenbalk 1: **Turven** → *Anytimers* | Whiteboard-tabel (11×11 zonder horizontale scroll), 60px tegels, "Wie ben je?" met 60s auto-reset | Alle 11 (gedeeld) | Enkele keren per week |
| **Huis-iPad** | Bovenbalk 2: **Huistaken** | Weekoverzicht alle 11 huisgenoten → tik op eigen naam opent 2-staps beschrijving + afvinken | Alle 11 (gedeeld) | 1–2× per week |
| **Huis-iPad** | Bovenbalk 3: **Agenda** → *Maand* / *Lijst* / *Datumprikker* | Alleen huisactiviteiten (geen eigen taken), "Activiteit toevoegen" via "Wie ben je?", Datumprikker alleen-lezen | Alle 11 (gedeeld) | Enkele keren per week |
| **Huis-iPad** | Bovenbalk 4: **Instellingen** | Apparaatkeuze, donker/licht, admin-login (automatisch uitloggen na 10 min) | Alleen beheerder | Zelden (eenmalig / noodgeval) |
| **MacBook** | Zijbalk (12 losse knoppen) | 1. Overzicht (4 cijferkaarten + 4 snelle acties), 2. Huisgenoten & accounts, 3. Rooster & taken, 4. Ruilen (admin, 12 weken), 5. Huisactiviteiten (+ prikkers verwijderen), 6. Anytimers (11×11 matrix + correctielog), 7. Bak-tijden (soorten & tijden), 8. Producten (& voorraad aan/uit), 9. Correcties & turven, 10. Maandafsluiting & e-mail (Lars), 11. Meldingen (logboek + test), 12. Instellingen | Alleen admin (Josse / fiscus) | Wekelijks / maandelijks |

**Belangrijkste knelpunten die nu al zichtbaar zijn (d):**
1. Op mobiel nemen `Mijn taak` en `Rooster` samen **2 van de 5 kostbare hoofdplekken** in, terwijl ze over hetzelfde onderwerp (*Taken*) gaan.
2. Openstaande actievragen (zoals de RSVP-kaart voor een huisactiviteit) staan nu verstopt bovenaan `Mijn taak` — wie alleen opent om te turven ziet ze niet.
3. Op de iPad zijn de knoppen in de bovenbalk (`40 px`) en de segmentknoppen (`40 px`) aan de kleine kant voor een gedeeld scherm op armlengte.
4. Op de MacBook staan **12 platte knoppen** onder elkaar zonder groepering; bij uitbreiding wordt dat een onoverzichtelijke lijst.

---

## 3. Wat de bronnen zeggen (per deelvraag)

Labels bij elke conclusie: **(a)** onderzoek of meting · **(b)** officiële richtlijn · **(c)** mening of best practice · **(d)** eigen afweging voor Huize Simba.

### 3.1 Hoofdnavigatie op de telefoon
- **Zichtbare onderbalk verslaat hamburgermenu:** In een gecontroleerde gebruikerstest van Nielsen Norman Group (NN/g, 2016) halveerde verborgen navigatie (zoals een hamburgermenu) de vindbaarheid bijna, duurden taken langer en vonden gebruikers taken moeilijker dan bij zichtbare navigatie **(a)** [1].
- **3 tot 5 gelijkwaardige bestemmingen:** Zowel Material Design 3 **(b)** [2] als Apple Human Interface Guidelines (HIG) **(b)** [3] adviseren voor de onderbalk (navigation bar / tab bar) **3 tot 5 hoofdbestemmingen** — nooit meer dan 5. NN/g merkt op dat op kleine telefoonschermen 4 of minder items extra rust geven, maar dat 5 nog past zolang de labels kort blijven **(b/c)** [1][4].
- **Duimbereik:** In veldonderzoek van Steven Hoober onder 1.333 smartphonegebruikers bediende **49%** de telefoon met één hand (met de duim) en **36%** met één hand vastgehouden en de andere hand tikkend **(a)** [5]. Latere analyses schatten dat circa 75% van de interacties met de duim gebeurt **(c)** [5]. De onderkant van het scherm is de makkelijkst bereikbare zone; een onderbalk hoort dus onderaan.
- **Spanning over een "Meer"-tab:** Apple HIG raadt een overloop-tab ("More") in principe af en stelt voor het aantal hoofdtabs te beperken **(b)** [3]. In de praktijk van veel apps (en bij een groeiende huisapp met instellingen, meldingen, agenda-koppeling en losse hulpfuncties) is één vaste plek rechtsonder voor secundaire zaken (`Meer` of `Instellingen`) echter de enige manier om niet boven de 5 hoofdtabs uit te komen **(c/d)**.

### 3.2 Subnavigatie binnen een onderdeel
- **Scheid hoofdnavigatie van subweergaven:** NN/g waarschuwt in *Tabs, Used Right* om navigatietabs (tussen hoofddelen) en in-paginatabs (binnen één onderdeel) nooit door elkaar te halen **(b/c)** [6]. Apple HIG bevestigt dit: een **tab bar** wisselt tussen losse hoofdonderdelen van de app, terwijl een **segmented control** binnen één context schakelt tussen verwante weergaven (zoals *Maand / Lijst* of *Turven / Bak-tijden / Anytimers*) **(b)** [3][7].
- **Hoeveel subtabs zijn te veel?** Apple HIG adviseert het aantal segmenten in een segmented control laag te houden zodat labels leesbaar blijven en tikdoelen niet te smal worden **(b)** [7]. Op een telefoonscherm van 390 px breed passen **2 tot 3 korte segmenten** ruim naast elkaar (ca. 115–175 px per knop). Bij 4 of meer subweergaven worden vaste segmenten te smal; dan passen **horizontaal scrollbare tabs/chips** (zoals Material Design 3 adviseert bij veel categorieën **(b)** [8]) of **aparte kaarten/subpagina's** beter **(d)**.
- **Accordeons (`<details>`) en modals:** Volgens NN/g's principe van *progressive disclosure* (stapsgewijs tonen) horen zelden gebruikte opties of detailacties achter een uitklapblok of subscherm, zodat het hoofdscherm rustig blijft **(b/c)** [9]. Het huidige `<details>`-blok "Voor iemand anders turven" op mobiel is hier een sterk voorbeeld van **(d)**.

### 3.3 Een Home-pagina ("Vandaag" vs. tegelscherm vs. geen Home)
- **Dashboard ("Vandaag") vs. direct taakscherm:** NN/g maakt scherp onderscheid tussen twee patronen **(b/c)** [10][11]:
  1. Een **dashboard / Home-tab** werkt goed voor snelle check-ins waarbij iemand in één oogopslag zijn status en openstaande zaken wil zien. *Valkuil:* als een gebruiker de app opent voor één snelle handeling (zoals turven), voegt een passief overzichtsscherm een extra tik toe.
  2. Een **tegelscherm (springboard / hub-and-spoke)** werkt alleen als een app veel losse, onafhankelijke functies heeft die niet in een onderbalk passen. *Valkuil:* "pogo-sticking" (steeds terug naar het tegelscherm moeten om van onderdeel te wisselen) en verrommeling bij groei **(b/c)** [11].
- **Toepassing op Huize Simba (d):** Een puur **tegelscherm** (Optie C) is ongeschikt omdat huisgenoten vaak schakelen tussen turven, agenda en taken. Een **actiegericht Vandaag-scherm** (Optie A) werkt wél, *mits* het geen passief plaatje is maar direct de 3–4 belangrijkste dingen van dit moment toont: (1) openstaande acties (RSVP, ruilverzoek, sluitende datumprikker), (2) eigen turfstand + snelle `+1 Bier`-knop, (3) eigen huistaak deze week, (4) eerstvolgende huisactiviteit. Zo blijft turven op **1 tik** én verdwijnt het probleem dat openstaande acties verstopt zitten onder `Mijn taak`.

### 3.4 Veelgebruikte handelingen (turven op 1–2 tikken)
- **Interactiekosten minimaliseren:** Hoe vaker een handeling voorkomt, hoe minder tikken hij mag kosten **(b/c)** [1][9].
- **Voor Huize Simba (d):** Op de **iPad** staat Turven altijd open als startscherm: **1 tik** op je naam = geturfd. Op **mobiel** blijft Turven óf **1 tik** vanaf het `Vandaag`-scherm (via een directe `+1 Bier`-knop op de eigen turfkaart) én **1 tik** naar de volledige `Turven`-tab in de onderbalk (dus max. 2 tikken voor een ander drankje of voor een huisactiviteit). Als Josse kiest voor Optie B (zonder `Vandaag`) en `Turven` als starttab instelt, is turven altijd direct 1 tik.

### 3.5 Huis-iPad (gedeeld, altijd-aan scherm)
- **Andere ergonomie dan een telefoon:** NN/g's onderzoek naar grote touchscreens en kiosken benadrukt dat gebruikers staand, schuin en op armlengte tikken **(a/b)** [12]. Minimale tikdoelen moeten fysiek minstens **1 cm × 1 cm** zijn (ca. 48–56 CSS-px of groter) met ruime tussenruimte (8–16 px) om missers te voorkomen **(b)** [12].
- **Geen diepe menu's, geen inlogverwarring:** Vergelijkbare muurtablets (zoals **Apple Home** en **Home Assistant**-wandpanelen — *als inspiratie, niet als bewijs* **(c)**) tonen grote status- en actietegels op het hoofdscherm met leesbare tekst van 1–1,5 meter afstand en zo min mogelijk klikdiepte.
- **Bovenbalk of zijbalk (navigation rail) op de iPad?** Zowel Apple HIG (moderne zwevende bovenbalk op iPadOS voor een beperkt aantal hoofdtabs **(b)** [3]) als Material Design 3 (navigation rail aan de linkerzijde voor 3–7 bestemmingen op tablets **(b)** [13]) zijn valide keuzes. Omdat de iPad-turflijst links al een vaste klok/voorraad-zijbalk heeft, zou een extra navigatie-zijbalk kostbare breedte van de 11 turftegels afsnoepen. De **huidige bovenbalk met 4 pagina's is dus de juiste keuze**, mits de knoppen groter worden (min. 48–52 px hoog), `Instellingen` minder opvallend uiterst rechts staat (tandwiel-icoon) en `Turven` het vaste startscherm blijft **(d)**.

### 3.6 MacBook-admin (brede beheerweergave)
- **Zijbalk is de standaard voor brede beheerapps:** Zowel Apple HIG (Sidebars op macOS/iPadOS **(b)** [14]) als Material Design 3 (Expanded Navigation Rail / Drawer op brede schermen **(b)** [13]) wijzen een **vaste linker zijbalk** aan als beste patroon zodra een app meer dan 5 onderdelen heeft.
- **Groepering voorkomt een lange knoppenlijst:** Apple HIG adviseert om bij meer dan ~6–7 zijbalk-items **sectiekopjes** (groepen) te gebruiken zodat de gebruiker in één oogopslag kan scannen **(b)** [14]. De huidige MacBook-zijbalk werkt al goed als basis, maar moet zijn 12 knoppen verdelen in 4 herkenbare groepen **(d)**.

### 3.7 Schaalbaarheid en inspiratie uit vergelijkbare apps
- **Voorbeelden ter inspiratie (geen bewijs, label (c)):**
  - *Splitwise / WieBetaaltWat* (kosten/turven): onderbalk met 4 hoofddelen (Groepen/Activiteit/Toevoegen/Account); zeldzame instellingen en overzichten zitten onder Account/Groep.
  - *Flatastic / OurHome* (huisgenoten-apps): vaste onderbalk per domein (Boodschappen, Taken, Kosten, Huishouden/Meer), zodat elk nieuw hulpmiddel in een bestaand domein valt.
  - *Apple Home / Home Assistant* (muurtablet): directe grote tegels op het hoofdscherm zonder persoonlijk profiel; beheer en instellingen weggewerkt uit de hoofdroute.
- **Les voor schaalbaarheid (d):** Koppel hoofdtabs aan **brede gebruikersdomeinen** (*Turven*, *Taken*, *Agenda*, *Meer*), niet aan losse functies (*Mijn taak* en *Rooster* apart). Dan past bijna elke nieuwe functie vanzelf in een bestaand domein.

### 3.8 Randvoorwaarden: tikdoelen, toegankelijkheid, PWA en gewenning
- **Tikdoelen — bronnen verschillen in minimum:**
  - W3C **WCAG 2.2 niveau AA (2.5.8)** eist minimaal **24 × 24 CSS-px** (of voldoende ruimte eromheen) als harde ondergrens voor alle aanwijsapparaten **(b)** [15].
  - W3C **WCAG 2.2 niveau AAA (2.5.5)** en **Apple HIG** adviseren **44 × 44 px/pt** voor touchscreens **(b)** [15][3].
  - **Material Design 3 / web.dev** adviseren **48 × 48 px** met minstens 8 px tussenruimte **(b)** [16].
  - *Keuze voor Huize Simba (d):* Houd **44 px** aan als hard minimum op mobiel (liefst 48 px voor hoofdknoppen) en **48–56 px** op de iPad.
- **PWA zonder build-stap:** MDN en web.dev adviseren `viewport-fit=cover` met `env(safe-area-inset-top/bottom)` voor randloze iPhones/Androids en `touch-action: manipulation` tegen tikvertraging **(b)** [16][17]. Zonder framework (pure HTML/CSS/JS) blijft de app razendsnel laden, maar moeten navigatiepatronen **eenvoudig en herbruikbaar** blijven (één vaste onderbalk, één vaste segmentbalk-component) zodat de code overzichtelijk blijft **(d)**.
- **Wat kost verandering voor huidige huisgenoten?** *Jakob's Law* en NN/g's onderzoek naar *change aversion* laten zien dat gebruikers gewoontes opbouwen en in het begin weerstand voelen als vertrouwde knoppen verplaatsen — zelfs als de nieuwe indeling beter is **(a/b)** [18]. De les: verander niet alles tegelijk, houd bekende namen en iconen zoveel mogelijk gelijk (`Turven`, `Agenda`), en verplaats alleen wat echt ruimte en rust oplevert (het samenvoegen van `Mijn taak` en `Rooster` onder `Taken`) **(d)**.

---

## 4. Vergelijking van de opties

Beoordeling op schaal **++** (zeer goed), **+** (goed), **±** (voldoende/neutraal), **−** (zwak).

| Criterium | **A.** Vandaag + 4 tabs (`Vandaag`, `Turven`, `Taken`, `Agenda`, `Meer`) *(met snelle +1 op Vandaag)* | **B.** 4 hoofdtabs zonder Home (`Turven`, `Taken`, `Agenda`, `Meer`) | **C.** Tegelscherm (launcher) als startpagina | **D.** Zijmenu / hamburgermenu (drawer) |
|---|---|---|---|---|
| **Vindbaarheid** | **++** Alles zichtbaar; open acties direct op Vandaag | **++** 4 duidelijke domeinen; open acties wel verspreid | **+** Startscherm duidelijk, maar veel pogo-sticking | **−** Onderzoek toont bijna halvering vindbaarheid [1] |
| **Aantal tikken veelgebruikte actie (turven)** | **++** 1 tik via snelle knop op Vandaag; 2 tikken voor ander product | **++** 1 tik (als Turven starttab is) of 2 tikken | **±** Minimaal 2 tikken (eerst tegel, dan actie) | **−** 3 tikken (menu open → Turven → actie) |
| **Schaalbaarheid (nieuwe functies)** | **+** Goed via subtabs (max 3) en Meer; onderbalk wel vol (5/5) | **++** Ruimte voor subtabs én nog 1 vrije hoofdtab (4/5) | **+** Makkelijk tegels bijzetten, maar risico op rommel | **++** Onbeperkte lijst, maar wordt snel onoverzichtelijk |
| **Bedienbaarheid met één hand (duim)** | **++** Onderbalk volledig in duimzone [5] | **++** Onderbalk ruim in duimzone, extra brede knoppen | **±** Bovenste tegels buiten duimbereik | **−** Hamburger-icoon linksboven is slechtste plek voor duim |
| **Toegankelijkheid (WCAG / schermlezer)** | **++** Standaard `<nav>` + `role="tablist"`, goed met toetsenbord | **++** Eenvoudigste structuur, grote tikdoelen | **+** Goed mits duidelijke focus-volgorde | **±** Focus-trap en aria-expanded extra foutgevoelig |
| **Bouwcomplexiteit (zonder framework)** | **+** Laag-gemiddeld (1 nieuw Vandaag-scherm bouwen) | **++** Zeer laag (alleen bestaande schermen hergroeperen) | **±** Gemiddeld (terug-navigatie en state beheren) | **±** Gemiddeld (overlay, animatie, backdrop, focus) |
| **Verandering t.o.v. nu** | **±** `Mijn taak`+`Rooster` → `Taken`; nieuw `Vandaag`-scherm | **+** Kleinste stap: 1 tab minder, bekende schermen blijven | **−** Volledig nieuwe werkwijze voor huisgenoten | **−** Grote breuk met huidige onderbalk |

**Conclusie vergelijking (d):**
- **Optie C (tegelscherm)** en **Optie D (hamburgermenu)** vallen af: ze kosten aantoonbaar meer tikken, scoren slechter op vindbaarheid en duimbereik, en dwingen een grote omschakeling af.
- **Optie A (actiegericht `Vandaag` + 4 tabs)** en **Optie B (4 tabs zonder Home)** zijn beide sterk.
- **Mijn voorkeur voor Mobiel is Optie A** *(met snelle `+1`-knop op `Vandaag`, en op de iPad géén `Vandaag`-tab)*. Reden: de app heeft inmiddels cross-domein acties (RSVP-vragen, ruilverzoeken, sluitende datumprikkers, eigen taak deze week) die nergens anders logisch samenkomen. Wil Josse echter zo min mogelijk veranderen en ruimte houden voor een 5e hoofddomein later, dan is **Optie B** een uitstekend en goedkoper alternatief (zie open vraag 1).

---

## 5. Aanbevolen structuur per weergave

Hieronder staat **elke bestaande functie** uit sectie 2 op zijn plek.

### 5.1 Mobiel (telefoon, standaard — 11 huisgenoten)

```text
[ Bovenbalk: Huize Simba · Week XX                          [Naam] ]
────────────────────────────────────────────────────────────────────
  Actief scherm (met optionele segmentbalk bovenaan, max 3 keuzes)
────────────────────────────────────────────────────────────────────
[ Onderbalk:  Vandaag  |  Turven  |  Taken  |  Agenda  |  Meer  ]
```

1. **Vandaag** *(nieuw startscherm — max. 4 compacte kaarten, geen lange lijst)*:
   - **Openstaande acties** *(alleen zichtbaar als er iets openstaat)*: open RSVP-vragen voor huisactiviteiten, openstaande ruilverzoeken (goedkeuren/afwijzen), datumprikkers die bijna sluiten.
   - **Snel turven**: jouw maandstand + directe knop `+1 Bier turven` (1 tik) + link "Ander drankje / huisactiviteit →" (opent `Turven`).
   - **Jouw taak deze week**: taaknaam, status (open/gedaan/vrij), vrijdag-vuilnisnotitie + snelle knop "Bekijken / afvinken" (opent `Taken`).
   - **Eerstvolgende in de agenda**: datum/tijd volgende huisactiviteit + jouw RSVP-status.
2. **Turven** *(segmentbalk met **3** subtabs — **Jaaroverzicht blijft géén 4e subtab**)*:
   - **Turven**: voorraad-waarschuwing (indien aan), productkiezer (12s reset), eigen turfkaart (`+1`), 10-min undo-balk, knop "Turven voor huisactiviteit" (modal), uitklapbaar "Voor iemand anders turven", voorraadkaart + aanvullen-modal (indien aan), maandtotaal + knop "Jaaroverzicht" (modal).
   - **Bak-tijden**: 4 soorten, podium, tijd invoeren, "Mijn tijden" + verwijderen, record-feed (laatste 20).
   - **Anytimers**: "Op mij" / "Van mij", inzetten, afronden, annuleren, verwijderen.
3. **Taken** *(samenvoeging van `Mijn taak` + `Rooster`, segmentbalk met **3** subtabs)*:
   - **Mijn taak**: eigen taak + volledige checklist, afvinken (vanaf zondag), actieve ruil terugdraaien, checker-paneel (alleen voor checker van de week).
   - **Rooster**: 12-weken weekrooster van alle huisgenoten + knop/uitklap "Alle taakbeschrijvingen" (of tik op taaknaam voor checklist).
   - **Ruilen**: nieuwe 12-weken ruil starten + overzicht openstaande/recente eigen ruilverzoeken.
4. **Agenda** *(segmentbalk met **3** subtabs)*:
   - Knop `+ Activiteit` bovenaan.
   - **Maand**: maandkalender met puntjes + daglijst (huisactiviteiten + eigen huistaken 60 dgn), RSVP Ja/Nee, bewerken/verwijderen (maker/admin).
   - **Lijst**: alle komende huisactiviteiten (zonder 60-dagengrens) + eigen huistaken.
   - **Datumprikker**: open/gesloten prikkers, aanmaken (mini-kalender), stemmen, matrix-tabel, definitieve datum kiezen & naar agenda zetten.
5. **Meer** *(vervangt `Instellingen`; gegroepeerde kaarten met korte rijen)*:
   - *Overzichten* (optionele snelkoppelingen): Jaaroverzicht, Alle taakbeschrijvingen.
   - *Jouw app*: Pushmeldingen aan/uit, Agenda op je telefoon (ICS-link), Weergave & thema (donker/licht), Apparaatkeuze (Mobiel/iPad/MacBook).
   - *Account*: Ingelogde naam, wachtwoord wijzigen, uitloggen.
   - *Beheer*: Admin-login / Adminpaneel openen (alleen zichtbaar of ingeklapt onderaan).

*Wat verandert er op mobiel t.o.v. nu?* `Mijn taak` en `Rooster` gaan samen onder **Taken**; **Vandaag** komt op plek 1 als actiegericht startscherm; `Instellingen` heet **Meer** (duidelijker als er later kleine hulpfuncties bijkomen); `Turven` en `Agenda` houden hun bekende 3 subtabs.

---

### 5.2 Huis-iPad (gedeeld, altijd aan — geen persoonlijke login)

```text
[ Bovenbalk: Huize Simba   |  Turven  |  Huistaken  |  Agenda  |    ⚙ ]
───────────────────────────────────────────────────────────────────────
  (Alleen op Turven) Segmentbalk: [  Turven  |  Bak-tijden  |  Anytimers  ]
───────────────────────────────────────────────────────────────────────
  Hoofdgebied (start altijd op Turven: linker klok/actie-zijbalk + 11 tegels)
```

1. **Turven** *(vast startscherm, 3 subtabs)*:
   - **Turven**: 2-koloms indeling blijft (links: klok/datum/maand, offline-pil, voorraad-widget indien aan, "Turven voor huisactiviteit", "Jaaroverzicht"; rechts: productkiezer, undo-balk, 11 grote naamtegels + 12e Maandtotaal-tegel).
   - **Bak-tijden**: 2×2 podia + record-feed + groot numeriek invoerscherm ("Wie ben je?", 60s undo).
   - **Anytimers**: 11×11 whiteboard-tabel zonder horizontale scroll + 60px tegels + "Wie ben je?" (60s auto-reset).
2. **Huistaken**: weekoverzicht alle 11 huisgenoten → tik op eigen naam opent 2-staps beschrijving + afvinken.
3. **Agenda** *(3 subtabs: `Maand | Lijst | Datumprikker`)*: alleen huisactiviteiten (geen persoonlijke taken), "Activiteit toevoegen" via "Wie ben je?", Datumprikker alleen-lezen.
4. **⚙ Instellingen** *(compact tandwiel rechts in de bovenbalk)*: apparaatkeuze, donker/licht, admin-login (met 10-minuten auto-uitloggen).

*Wat verandert er op de iPad t.o.v. nu?* De structuur blijft herkenbaar (géén Home-tab), maar de bovenbalkknoppen en segmentknoppen worden groter (min. 48–52 px hoog) en `Instellingen` wordt een ingetogen tandwiel uiterst rechts zodat niemand er per ongeluk op tikt.

---

### 5.3 MacBook (alleen admin)

```text
┌──────────────────────────┬──────────────────────────────────────────┐
│ Huize Simba · Beheer     │  [Titel actieve sectie]                  │
│                          │                                          │
│ ALGEMEEN                 │  Werkgebied (kaarten, tabellen,          │
│  • Overzicht             │  formulieren)                            │
│  • Huisgenoten & accounts│                                          │
│                          │                                          │
│ TURVEN & HUIS            │                                          │
│  • Producten [& voorraad]│                                          │
│  • Correcties & turven   │                                          │
│  • Maandafsluiting       │                                          │
│  • Anytimers             │                                          │
│  • Bak-tijden            │                                          │
│                          │                                          │
│ ROOSTER & AGENDA         │                                          │
│  • Rooster & taken       │                                          │
│  • Ruilen (admin)        │                                          │
│  • Huisactiviteiten      │                                          │
│                          │                                          │
│ SYSTEEM                  │                                          │
│  • Meldingen             │                                          │
│  • Instellingen          │                                          │
└──────────────────────────┴──────────────────────────────────────────┘
```

*Wat verandert er op de MacBook t.o.v. nu?* Alle 12 bestaande beheeronderdelen (inclusief Jaaroverzicht-knop op Overzicht) blijven behouden, maar krijgen **4 visuele groepen** met kleine kopjes in de zijbalk en een duidelijke actieve markering.

---

## 6. Ontwerpregels voor nieuwe functies (direct bruikbaar voor `r03-1-eisen.md`)

1. **Maximaal 5 hoofdtabs op mobiel, nooit een 6e.** De onderbalk bevat ten hoogste 5 bestemmingen met een icoon én een label van 1 woord.
2. **Maximaal 3 segmenten in een vaste segmentbalk.** Krijgt een onderdeel meer dan 3 subweergaven op mobiel, dan schakelt het over op horizontaal scrollbare chips of een overzichtslijst/subpagina — nooit 4 smalle vaste segmenten naast elkaar.
3. **Geen verborgen hoofdnavigatie.** Gebruik geen hamburgermenu voor dagelijkse of wekelijkse functies.
4. **Geen geneste subtabs.** Maximaal 2 navigatielagen (hoofdtab → subtab). Detailacties openen in een modal of een enkel detail-scherm met duidelijke terugknop.
5. **Eén-tik-regel voor turven.** De meest gebruikte handeling (`+1` standaardproduct turven) blijft op zowel mobiel als iPad bereikbaar in maximaal 1 tik vanaf het startscherm.
6. **Gedeelde iPad blijft persoonloos.** De iPad krijgt nooit persoonlijke startschermen of blijvende gebruikers-logins. Persoonsgebonden acties op de iPad gebruiken het bestaande "Wie ben je?"-patroon met automatische reset (60 s).
7. **Wat in `Meer` hoort (mobiel).** Alleen functies die minder dan 1× per week worden gebruikt (instellingen, account, meldingen, agenda-koppeling, thema, apparaatkeuze, naslag/overzichten).
8. **MacBook-zijbalk altijd gegroepeerd.** Nieuwe admin-onderdelen komen onder een van de 4 vaste groepen (*Algemeen*, *Turven & huis*, *Rooster & agenda*, *Systeem*); pas bij >5 items in één groep wordt een groep gesplitst.
9. **Labels zijn kort en in gewone Nederlandse taal.** Maximaal 1–2 woorden per tab/subtab, zonder Engelse termen waar een gewoon Nederlands woord bestaat.

### Beslisboom: waar komt een nieuwe functie?

```text
Nieuwe functie voor Huize Simba
  │
  ├─ Alleen voor de beheerder?
  │    └─ JA → Alleen in MacBook-zijbalk onder de passende groep (1 van de 4).
  │
  ├─ Gebruik < 1× per week (instelling, voorkeur, naslag, export)?
  │    └─ JA → In tab "Meer" (mobiel) of achter een knop/kaart in een bestaand scherm.
  │
  ├─ Past het inhoudelijk bij Turven, Taken of Agenda?
  │    ├─ JA, en het is een actie/detail bij een bestaand scherm → Knop, kaart of modal in dat scherm.
  │    ├─ JA, en het is een eigen weergave:
  │    │    ├─ Heeft die tab nu < 3 subtabs? → Voeg toe als subtab in de segmentbalk.
  │    │    └─ Heeft die tab al 3 subtabs? → Zet als kaart/link in het hoofdscherm van die tab,
  │    │       óf schakel die tab over naar horizontaal scrollbare chips (max. 5).
  │    └─ NEE (echt nieuw dagelijks/wekelijks domein, bijv. boodschappen of huispot):
  │         ├─ Zijn er nu < 5 hoofdtabs (Optie B)? → Mag een nieuwe hoofdtab worden.
  │         └─ Zijn er al 5 hoofdtabs (Optie A)? → Voeg eerst samen met een verwant domein,
  │            óf heroverweeg of een bestaande tab (zoals Vandaag) ruimte moet maken.
  │
  └─ Relevant op de gedeelde huis-iPad?
       └─ Alleen tonen als het zonder persoonlijke login nuttig is én met grote tikdoelen werkt.
```

---

## 7. Aandachtspunten voor de UI-bouw

- **Tikdoelen opwaarderen (concrete check uit huidige `style.css`):**
  - `.phone-nav-btn` is nu `52 px` hoog — **goed**.
  - `.segmented-btn` is nu `40 px` hoog — **verhogen naar minstens 44 px** op mobiel en **48 px** op iPad (voldoet aan Apple HIG 44 pt en WCAG AAA [3][15]).
  - `.ipad-nav-btn` is nu `40 px` hoog — **verhogen naar 48–52 px** met minstens 10–12 px tussenruimte voor tikken op armlengte [12].
  - Zorg voor `touch-action: manipulation` op knoppen om dubbele tikvertraging te voorkomen [16].
- **Toegankelijkheid (WCAG 2.2):**
  - Contrast minimaal **4,5:1** voor normale tekst en **3:1** voor grote tekst en knoppen/randen, gecontroleerd in **zowel donker als licht thema** (in r02 bleek rood op lichte achtergrond bij `.btn-danger` al te licht; test elke nieuwe tab/badge in beide thema's).
  - Gebruik semantische HTML (`<nav>`, `aria-current="page"` op actieve hoofdtab, `role="tablist"`/`aria-selected` op segmentbalken) en zichtbare `:focus-visible`-randen voor toetsenbordgebruik op de MacBook.
- **PWA & schermranden:**
  - Behoud `viewport-fit=cover` en `env(safe-area-inset-bottom)` op de onderbalk (in r02 al goed ingericht) zodat de iPhone-homebalk de tabs niet overlapt [17].
  - Test bij elke wijziging op 0 horizontale overflow (`scrollWidth === clientWidth`) op 390×844 (iPhone) en 1024×768 / 1194×834 (iPad).
- **Huis-iPad specifiek:**
  - Start na herladen of lange inactiviteit altijd terug op `Turven` (of behoud de 60s auto-reset op schermen met "Wie ben je?").
  - Plaats geen destructieve knoppen vlak tegen de schermrand (bezel-effect op tablets [12]).
- **Zachte overgang voor huidige huisgenoten:**
  - Huisgenoten kennen nu `Turven` en `Agenda`. Laat die namen en iconen exact gelijk [18].
  - Geef bij het nieuwe `Taken`-tabblad duidelijke segmentnamen (`Mijn taak | Rooster | Ruilen`) zodat iedereen in 1 seconde ziet waar `Rooster` gebleven is.
- **Bouwen zonder framework (statische HTML/CSS/JS):**
  - Houd navigatie-state centraal in één plek (`app.js`), met één herbruikbare helper voor segmentbalken en één vaste CSS-klasse voor kopjes/kaarten. Dat voorkomt dubbele code en maakt later uitbreiden in ronde 03 en 04 veel minder foutgevoelig.

---

## 8. Risico's en open vragen voor Josse

1. **Wel of geen `Vandaag`-startscherm op de telefoon (Optie A vs. Optie B)?**
   - *Risico:* Een `Vandaag`-scherm dat te vol wordt werkt averechts, en bezet de 5e en laatste plek in de onderbalk. Zonder `Vandaag` (Optie B) blijven openstaande acties (RSVP, ruilverzoeken) verspreid over `Taken` en `Agenda`.
   - *Advies:* Kies **Optie A** (compact, actiegericht `Vandaag`-scherm met snelle `+1 Bier`-knop en openstaande acties).
   - *Keuze voor Josse:* Wil je op de telefoon openen op **Vandaag** (5 tabs, Optie A) of liever direct op **Turven** / **Taken** zonder Vandaag-scherm (4 tabs, Optie B)?

2. **Welke functies komen er in ronde 03 en daarna nog bij?**
   - *Risico:* Als er straks een groot, dagelijks nieuw domein bijkomt (bijvoorbeeld boodschappenlijst of huispot/declaraties), zit een 5-tabs onderbalk al vol.
   - *Advies:* Check vóór het vastleggen van `r03-1-eisen.md` of alle geplande r03-functies binnen `Turven`, `Taken`, `Agenda` of `Meer` passen.
   - *Keuze voor Josse:* Verwacht je in ronde 03 of later een heel nieuw dagelijks onderwerp naast Turven, Taken en Agenda?

3. **Wat wordt de 3e subtab onder `Taken`: `Ruilen` of `Beschrijvingen`?**
   - *Risico:* `Taken` krijgt straks 4 verwante dingen (Mijn taak, Weekrooster, Ruilen, Alle beschrijvingen), maar een segmentbalk mag op mobiel maar 3 knoppen hebben.
   - *Advies:* Zet **`Mijn taak | Rooster | Ruilen`** als de 3 subtabs, en maak alle taakbeschrijvingen bereikbaar via een knop/kaart in `Rooster` (en door op een taaknaam te tikken).
   - *Keuze voor Josse:* Vind je `Mijn taak | Rooster | Ruilen` logischer, of liever `Mijn taak | Rooster | Beschrijvingen` met de ruilknop op `Mijn taak`?

4. **Mag `Instellingen` op mobiel `Meer` gaan heten?**
   - *Risico:* Sommige huisgenoten zoeken heel letterlijk naar het woord "Instellingen" voor hun wachtwoord of agenda-link.
   - *Advies:* Noem de 5e tab **`Meer`** (met een duidelijk menu-/tandwiel-icoon) en zet bovenaan die pagina de kop *Instellingen & meer*, zodat er ruimte is voor extra naslag/hulpfuncties zonder het woord kwijt te raken.
   - *Keuze voor Josse:* `Meer` of gewoon `Instellingen` houden?

5. **Mag `Instellingen` op de huis-iPad een klein tandwiel-icoon rechtsboven worden?**
   - *Risico:* Op de iPad moeten beheerders het tandwiel nog wel kunnen vinden, maar gewone gebruikers hoeven er nooit te zijn.
   - *Advies:* Ja — een duidelijk tandwiel-icoon (48×48 px) rechtsboven met `aria-label="Instellingen"` geeft de 3 echte huispagina's (`Turven`, `Huistaken`, `Agenda`) meer ruimte en voorkomt mis-tikken.
   - *Keuze voor Josse:* Akkoord met een tandwiel-icoon rechtsboven op de iPad, of liever het woord "Instellingen" laten staan?

---

## 9. Bronnenlijst

Alle bronnen geraadpleegd op **10 december 2026**.

1. **(a) Onderzoek:** Pernice, K. & Budiu, R. (2016). *Hamburger Menus and Hidden Navigation Hurt UX Metrics*. Nielsen Norman Group. https://www.nngroup.com/articles/hamburger-menus/ (geraadpleegd 10-12-2026).
2. **(b) Officiële richtlijn:** Google Material Design 3 (2024–2026). *Navigation bar — Guidelines*. https://m3.material.io/components/navigation-bar/guidelines (geraadpleegd 10-12-2026).
3. **(b) Officiële richtlijn:** Apple Inc. (2024–2026). *Human Interface Guidelines — Tab bars*. Apple Developer. https://developer.apple.com/design/human-interface-guidelines/tab-bars (geraadpleegd 10-12-2026).
4. **(b/c) Onderzoek & richtlijn:** Laubheimer, P. / Nielsen Norman Group (2015, bijgewerkt). *Basic Patterns for Mobile Navigation: A Primer*. https://www.nngroup.com/articles/mobile-navigation-patterns/ (geraadpleegd 10-12-2026).
5. **(a) Onderzoek:** Hoober, S. (2013). *How Do Users Really Hold Mobile Devices?* UXmatters (observatieonderzoek onder 1.333 gebruikers). https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php (geraadpleegd 10-12-2026).
6. **(b/c) Richtlijn & onderzoek:** Nielsen, J. / Nielsen Norman Group (2016). *Tabs, Used Right*. https://www.nngroup.com/articles/tabs-used-right/ (geraadpleegd 10-12-2026).
7. **(b) Officiële richtlijn:** Apple Inc. (2024–2026). *Human Interface Guidelines — Segmented controls*. Apple Developer. https://developer.apple.com/design/human-interface-guidelines/segmented-controls (geraadpleegd 10-12-2026).
8. **(b) Officiële richtlijn:** Google Material Design 3 (2024–2026). *Tabs — Guidelines*. https://m3.material.io/components/tabs/guidelines (geraadpleegd 10-12-2026).
9. **(b/c) Richtlijn & onderzoek:** Nielsen, J. / Nielsen Norman Group (2006, bijgewerkt). *Progressive Disclosure*. https://www.nngroup.com/articles/progressive-disclosure/ (geraadpleegd 10-12-2026).
10. **(c) Best practice:** Nielsen Norman Group (2020–2024). *Dashboards: Making Charts and Graphs Easier to Understand / Mobile Navigation & Hub-and-Spoke*. https://www.nngroup.com/articles/dashboards-preattentive/ (geraadpleegd 10-12-2026).
11. **(b/c) Richtlijn & onderzoek:** Budiu, R. / Nielsen Norman Group (2015–2022). *Mobile Navigation: Image Grids or Text Lists? & Hub-and-Spoke Patterns*. https://www.nngroup.com/articles/mobile-navigation-patterns/ (geraadpleegd 10-12-2026).
12. **(a/b) Onderzoek & richtlijn:** Anthony, T. / Budiu, R. / Nielsen Norman Group (2019). *Touch Targets on Touchscreens*. https://www.nngroup.com/articles/touch-target-size/ (geraadpleegd 10-12-2026).
13. **(b) Officiële richtlijn:** Google Material Design 3 (2024–2026). *Navigation rail — Guidelines*. https://m3.material.io/components/navigation-rail/guidelines (geraadpleegd 10-12-2026).
14. **(b) Officiële richtlijn:** Apple Inc. (2024–2026). *Human Interface Guidelines — Sidebars*. Apple Developer. https://developer.apple.com/design/human-interface-guidelines/sidebars (geraadpleegd 10-12-2026).
15. **(b) Officiële standaard:** W3C (2023, bijgewerkt 2024). *Web Content Accessibility Guidelines (WCAG) 2.2 — Success Criterion 2.5.8 Target Size (Minimum) & 2.5.5 Target Size (Enhanced)*. https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html (geraadpleegd 10-12-2026).
16. **(b) Officiële richtlijn:** Google web.dev (2020–2024). *Accessible tap targets*. https://web.dev/articles/accessible-tap-targets (geraadpleegd 10-12-2026).
17. **(b) Officiële documentatie:** MDN Web Docs (Mozilla, 2024–2026). *env() — CSS: Cascading Style Sheets (safe-area-inset-*)*. https://developer.mozilla.org/en-US/docs/Web/CSS/env (geraadpleegd 10-12-2026).
18. **(a/b) Onderzoek & principe:** Nielsen, J. / Nielsen Norman Group (2000, bijgewerkt 2020). *Jakob's Law of Internet User Experience* & *Users Hate Change*. https://www.nngroup.com/videos/jakobs-law-internet-ux/ (geraadpleegd 10-12-2026).
