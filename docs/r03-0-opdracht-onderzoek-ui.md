# r03-0 · Opdracht voor Antigravity (Neon): onderzoek naar de beste indeling en UI van de huisapp

Uitvoerder: **Antigravity, model Neon 4** (onderzoek en afweging, geen bouwwerk).
Opdrachtgever: Josse. Taal van alles wat je schrijft: **Nederlands**, in gewone taal (Josse is geen programmeur).
Resultaat: één bestand, `docs/r03-0-onderzoek-ui.md` (zie "Wat je oplevert").

## 1. Waarom dit onderzoek
De huisapp van Huize Simba krijgt in ronde 03 een flink aantal aanpassingen en nieuwe functies. Er zijn er nu al veel (huistaken, rooster, ruilen, agenda met datumprikker, turven, anytimers, bak-tijden, voorraad, jaaroverzicht, meldingen, instellingen, beheer). Met nog meer functies dreigt de app een wirwar te worden.

Josse wil eerst weten **hoe je veel functies het beste overzichtelijk toont**, onderbouwd met goede bronnen. Daarna laat hij jou (in een volgende opdracht) alle aanpassingen bouwen, **inclusief de nieuwe indeling en UI**. Jouw onderzoek wordt dus de basis voor de UI-eisen van die bouwronde. Schrijf het zo dat het daar direct bruikbaar voor is.

## 2. Wat je NIET doet
- Geen code wijzigen, niets bouwen, geen migraties, niets in `public/`, `api/` of `supabase/` aanpassen.
- Geen git-acties op `main`. Je maakt alleen het ene resultaatbestand in `docs/`; Claude Code of Josse regelt later het committen.
- Geen meldingen, mails of Vercel-acties. Productie niet aanraken.
- Geen nieuwe functies verzinnen. Alleen onderzoeken waar bestaande en aangekondigde functies het best komen te staan.

## 3. Context (controleer dit zelf in de code, ga niet blind op deze samenvatting af)
- App: statische HTML/CSS/JS in `public/` (geen build-stap, geen framework), serverfuncties in `api/`, Vercel + Supabase. PWA. Alles Nederlandstalig. Licht en donker thema.
- Gebruikers: 11 huisgenoten, bijna allemaal op hun telefoon; daarnaast een gedeelde huis-iPad (altijd aan, korte handelingen, vaak op afstand aangetikt) en een MacBook-weergave alleen voor de admin.
- Er zijn drie weergaven: **mobiel (standaard)**, **huis-iPad** en **MacBook (admin)**.
- Huidige navigatie (te controleren in `public/index.html`, `public/js/app.js`, `public/js/macbook.js`, `public/js/admin.js`, `public/css/style.css`):
  - Mobiel: onderbalk met 5 tabs (Mijn taak, Rooster, Agenda, Turven, Instellingen).
  - iPad: bovenbalk met 4 pagina's (Turven, Huistaken, Agenda, Instellingen); onder Turven staan subtabs (Turven, Bak-tijden, Anytimers).
  - MacBook: brede beheerweergave (huisgenoten en accounts, rooster, ruilen, huisactiviteiten, voorraad, correcties, maandafsluiting).
- Lees ook `README.md` (map hierboven), `AGENTS.md` en de rapporten `docs/r01-4-rapport.md` en `docs/r02-4-rapport.md` om te zien wat er al is.
- **Maak eerst zelf een volledige inventaris** van alle schermen en functies per weergave (wat bestaat er, hoe vaak gebruikt het waarschijnlijk worden, wie gebruikt het). Dit is stap 1 van je resultaat.

## 4. De onderzoeksvraag
> Wat is de beste manier om deze app met veel functies overzichtelijk te houden, voor telefoon, huis-iPad en MacBook-admin, zodat huisgenoten zonder uitleg snel vinden wat ze zoeken en er later nieuwe functies bij kunnen zonder dat het een wirwar wordt?

Beantwoord minstens deze deelvragen:
1. **Hoofdnavigatie op de telefoon.** Onderbalk, zijmenu, hamburger, tegelscherm of iets anders? Hoeveel hoofdonderdelen zijn verantwoord? Wat hoort wel en niet in de hoofdnavigatie?
2. **Subnavigatie binnen een onderdeel.** Tabs, segmented control, scrollbare chips, accordeons of aparte pagina's? Wanneer welke? Hoeveel subtabs zijn te veel?
3. **Een Home-pagina?** Is een startscherm zinvol, en zo ja: een "Vandaag"-overzicht met live info (eigen taak, volgende agenda-item, eigen turfstand, openstaande acties) of een tegelscherm met snelkoppelingen? Wat zijn de voor- en nadelen, en wat zegt onderzoek erover?
4. **Veelgebruikte handelingen.** Turven is waarschijnlijk de meest gebruikte handeling. Hoe houd je die op één of twee tikken, zonder dat de rest eronder lijdt?
5. **Huis-iPad.** Wat werkt voor een gedeeld, altijd-aan scherm dat mensen vluchtig bedienen (grote doelen, weinig diepte, geen inlogverwarring)? Is de huidige bovenbalk de goede keuze of past iets anders beter?
6. **MacBook-admin.** Past een zijbalk (sidebar) of een andere structuur beter bij een brede beheerweergave met veel beheertaken?
7. **Schaalbaarheid.** Welke eenvoudige ontwerpregels zorgen dat nieuwe functies een logische plek krijgen (bijvoorbeeld een beslisboom: "komt dit in een bestaand onderdeel, een subtab, of een nieuw onderdeel?")?
8. **Randvoorwaarden.** Duimbereik op grote telefoons, minimale tikdoelen, toegankelijkheid (contrast, schermlezers, toetsenbord), licht/donker, PWA-gedrag, prestaties zonder build-stap, en het feit dat huisgenoten al aan de huidige app gewend zijn (wat kost verandering?).

## 5. Opties die je minimaal vergelijkt
Vergelijk deze opties (en voeg een betere toe als je die vindt), per weergave waar relevant:
- **A.** Home ("Vandaag") + 4 hoofdtabs met subtabs per onderdeel en een "Meer"-tab voor instellingen. (Startpunt-hypothese, zie hieronder.)
- **B.** 4 à 5 hoofdtabs zonder Home, met subtabs en "Meer".
- **C.** Tegelscherm als startpagina (launcher) met onderdelen erachter, onderbalk alleen voor terugkeren.
- **D.** Zijmenu of hamburger (drawer) voor alle onderdelen.
Beoordeel elke optie op: vindbaarheid, aantal tikken voor veelgebruikte handelingen, schaalbaarheid, bedienbaarheid met één hand, toegankelijkheid, bouwcomplexiteit zonder framework, en verandering ten opzichte van nu.

**Startpunt-hypothese (om te toetsen en gerust te weerleggen, niet om over te nemen):**
Mobiel: onderbalk met 5 hoofdtabs: *Home* (Vandaag-overzicht, nieuw), *Taken* (subtabs Mijn taak, Rooster, Ruilen), *Agenda* (subtabs Agenda, Datumprikker), *Turven* (subtabs Turven, Bak-tijden, Anytimers, Jaaroverzicht), *Meer* (instellingen, meldingen, thema). Beheer blijft alleen op de MacBook. Nieuwe functies: eerst een bestaande tab zoeken, dan een subtab, nooit een zesde hoofdtab. De iPad krijgt dezelfde groepering.
Een eerste, snelle verkenning door Claude (chat) vond: een onderbalk werkt voor 3 tot 5 gelijkwaardige hoofdbestemmingen, verborgen navigatie (hamburger) wordt slechter gevonden, en subonderdelen horen in een segmented control en niet in extra hoofdtabs. **Controleer dit zelf aan de bron en wees kritisch**; neem het niet over omdat het hier staat.

## 6. Eisen aan bronnen (belangrijk)
- Gebruik **gezaghebbende, primaire bronnen**. Denk aan: Material Design 3 (navigation bar, navigation rail, tabs), Apple Human Interface Guidelines (tab bars, segmented controls, sidebars, iPad), Nielsen Norman Group (onderzoek naar navigatie, tabs, informatiearchitectuur), W3C WCAG 2.2 (o.a. doelgrootte), MDN en web.dev (PWA), en waar beschikbaar peer-reviewed of gedocumenteerd gebruikersonderzoek.
- Kijk ook naar **vergelijkbare apps** voor inspiratie (huishoud- en huisgenoten-apps, kostenverdeel-apps, smart-home dashboards op een muurtablet). Noem ze als voorbeeld, niet als bewijs.
- **Geen** SEO-lijstjes, anonieme blogs, of AI-gegenereerde samenvattingen als hoofdbron. Als je ze toch gebruikt, label ze duidelijk als zwakke bron.
- Elke belangrijke bewering in je resultaat krijgt een **bronverwijzing** (titel, uitgever, link, jaar of datum van de bron). Zet onderaan een genummerde bronnenlijst. Streef naar minimaal 10 verschillende bronnen, waarvan minimaal 4 echt onderzoek of officiële richtlijnen.
- Maak onderscheid tussen **(a) onderzoek of meting**, **(b) officiële richtlijn**, **(c) mening of best practice** en **(d) jouw eigen afweging**. Label dat zichtbaar.
- Parafraseer. Geen lange citaten overnemen; hooguit een korte quote van minder dan 15 woorden per bron, tussen aanhalingstekens.
- Staat er iets niet te vinden of spreken bronnen elkaar tegen? Zeg dat eerlijk in plaats van iets te verzinnen.
- Vermeld bij elke bron wanneer je hem hebt geraadpleegd.

## 7. Wat je oplevert: `docs/r03-0-onderzoek-ui.md`
Maximaal ongeveer 6 pagina's, in deze volgorde:
1. **Samenvatting en aanbeveling** (maximaal 10 regels): welke indeling raad je aan en waarom.
2. **Inventaris**: tabel met alle huidige schermen en functies per weergave (mobiel, iPad, MacBook), met een inschatting van gebruiksfrequentie en wie het gebruikt.
3. **Wat de bronnen zeggen**: de kernbevindingen per deelvraag (sectie 4), met bronverwijzingen en labels (a/b/c/d).
4. **Vergelijking van de opties** (sectie 5) in een tabel met de criteria, plus een korte conclusie.
5. **Aanbevolen structuur per weergave**: een eenvoudige schets in tekst (lijst of ASCII) van de hoofdnavigatie en subnavigatie voor mobiel, iPad en MacBook, met **elke bestaande functie** op een plek gezet. Zeg ook wat er verandert ten opzichte van nu.
6. **Ontwerpregels voor nieuwe functies**: korte genummerde regels (bijvoorbeeld maximum aantal hoofdtabs, wanneer een subtab, wat in "Meer" hoort, wat nooit in de hoofdnavigatie komt) en een beslisboom voor waar een nieuwe functie hoort. Schrijf ze zo dat ze letterlijk als eis in `r03-1-eisen.md` kunnen.
7. **Aandachtspunten voor de UI-bouw**: tikdoelen, toegankelijkheid, licht/donker, iPad-specifiek, overgang voor huisgenoten die de huidige app kennen, en wat dit betekent voor een bouw zonder framework.
8. **Risico's en open vragen voor Josse**: maximaal 5, in gewone taal, elk met jouw advies en de keuze die Josse moet maken.
9. **Bronnenlijst**.

## 8. Afronden
- Zet het resultaat in `docs/r03-0-onderzoek-ui.md`. Maak geen andere bestanden aan, behalve eventueel een submap `docs/r03-0-bronnen/` als je screenshots of uittreksels als onderbouwing wilt bewaren (alleen korte, niet auteursrechtelijk beschermde uittreksels).
- Controleer voor je klaar meldt: staat bij elke kernbewering een bron, staat elke bestaande functie in de aanbevolen structuur, en staan de ontwerpregels er in een vorm die als eis bruikbaar is?
- Meld in de chat kort: waar het bestand staat, de aanbeveling in maximaal 5 regels, en de open vragen voor Josse.
- Josse bespreekt het resultaat daarna met Claude (chat) en stelt dan de lijst met aanpassingen samen; pas daarna volgt de bouwopdracht.
