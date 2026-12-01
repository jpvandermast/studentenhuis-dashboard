# Eisen ronde 01: fixes, agenda met aanwezigheid, datumprikker, turven voor huisactiviteit en livegang

*App: studentenhuis-dashboard (Huize Simba) · Datum: 1 december 2026 · Opgesteld met Josse in Claude chat*

## Afspraken voor deze ronde
- **Soort:** aanpassing (bouwt voort op branch `ronde-2`, die nog niet op `main` staat)
- **Uitvoering:** in één keer. Stap 0 (crashfix, `docs/r00-crashfix-claude-code.md`) doet Claude Code vooraf; daarna bouwt Antigravity onderdelen 1 t/m 5 achter elkaar door tot alles af is, en controleert Claude Code het geheel.
- **Fase-indeling binnen deze ronde:** 1 fixes (B) → 2 agenda en aanwezigheid (C, D) → 3 datumprikker (E) → 4 turven voor huisactiviteit (F) → 5 livegang voorbereiden (L).
- **Live zetten:** direct mergen als alle controles goed zijn. Volgorde: eerst `ronde-2` naar `main`, dan `r01-agenda-prikker-fixes`. **Vóór het mergen** controleert Claude Code dat de Vercel Cron (maandafsluiting) uit staat; staat hij aan, dan eerst melden aan Josse en niet mergen. Mergen bouwt productie opnieuw met de nieuwe mailinstellingen (`GMAIL_USER` = huizesimba2).
- **Branch:** `r01-agenda-prikker-fixes`, aangemaakt vanaf `ronde-2` **na** de crashfix van Claude Code (niet vanaf `main`).
- **Database:** nieuwe migratie `supabase/migration_r01.sql`, additief en idempotent. Antigravity voert hem niet uit; Claude Code voert hem uit na de controle en vóór het mergen.
- Oude bestanden `18-…` en `19-…` in de hoofdmap zijn deels ingehaald door deze ronde.

## Doel
De huisgenoten kunnen weer inloggen en hun wachtwoord herstellen, en de app is klaar om echt in gebruik te nemen. De agenda wordt de plek voor huisavonden: iedereen geeft aan of hij erbij is, krijgt meldingen bij nieuwe of verzette activiteiten, kan samen een datum prikken en kan biertjes turven voor een huisactiviteit, waarbij de kosten worden gedeeld door de deelnemers.

## Gebruikers en apparaten
- 11 huisgenoten op hun telefoon (390×844), mobiele weergave, ingelogd op naam.
- Huis-iPad (gedeeld, 1024×768 en 1366×1024), iPad-weergave, niet persoonlijk ingelogd.
- Admin (`huizesimba1@gmail.com`) op de MacBook (1440×900), MacBook-weergave.

## Eisen (checklist)

### A. Stap 0: door Claude Code vóór Antigravity (alleen controleren in de review)
- [ ] **A1** Elke `api/**`-route laadt en werkt op Vercel; inloggen op naam geeft geen HTTP 500 meer — *klaar als:* runtime-logs zonder `ERR_REQUIRE_ESM`/`Application exited with code 1`, en de test "alle api-bestanden laden" staat in `tests/` en is groen.
- [ ] **A2** Preview-links openen zonder Vercel-login (Josse zei ja op 1 december) — *klaar als:* Preview-URL opent op een telefoon zonder Vercel-account.
- [ ] **A3** `AGENTS.md`, `CLAUDE.md`, `README.md` staan in `app/`.

### B. Fixes uit de briefing (vaste eisen)
- [ ] **B1** Wachtwoord vergeten / instellen: op het inlogscherm een link "Wachtwoord vergeten?" die `resetPasswordForEmail` aanroept met `redirectTo` afgeleid van `window.location.origin` — *klaar als:* de mail verwijst naar de app-URL waarop je hem aanvroeg (niet localhost), de app het herstel-token herkent en een scherm "Nieuw wachtwoord instellen" toont dat `updateMyPassword()` uit `public/js/api.js` gebruikt, en je daarna met het nieuwe wachtwoord kunt inloggen.
- [ ] **B2** De Supabase **Site URL en andere Auth-instellingen worden niet gewijzigd** (gedeeld met de studiewebsite). In het rapport en in `docs/r01-7-handmatig.md` staat de exacte lijst Redirect URLs die Josse zelf toevoegt (productie-URL, stabiele Preview-URL van de branch, eventueel `http://localhost:<poort>`).
- [ ] **B3** Admin kan in de MacBook-weergave (Huisgenoten & accounts) per huisgenoot met account op "Wachtwoord terugzetten" klikken → wachtwoord wordt het standaardwachtwoord `huizesimba`, via een nieuwe `api/admin/*`-route met service-key die eerst controleert dat de aanvrager in `sd_admins` staat — *klaar als:* een niet-admin krijgt 403; na terugzetten kan de huisgenoot inloggen met het standaardwachtwoord; er is een bevestigingsvraag vóór het terugzetten.
- [ ] **B4** Afzender: teksten noemen `huizesimba2@gmail.com` als afzender of geen vast adres (o.a. `public/js/admin.js` rond regel 967, README, `.env.example`). Het **inlogadres van de admin blijft `huizesimba1@gmail.com`** (Supabase Auth, `sd_admins`, `public/js/settings.js`) — *klaar als:* `grep -rn huizesimba1` laat alleen admin-login-plekken zien.
- [ ] **B5** "Account aanmaken" (`api/admin/create-account.js`) werkt voor elke huisgenoot zonder account; daarna kan die huisgenoot inloggen met naam + `huizesimba` — *klaar als:* getest op de Preview met een testhuisgenoot of een echte huisgenoot in overleg; geen 500.

### C. Agenda: huisactiviteiten uitbreiden (op dezelfde pagina als de agenda)
- [ ] **C1** De lijst van huisactiviteiten op de agendapagina toont **alle** komende activiteiten, zonder maximum aantal dagen (nu 60 dagen) — *klaar als:* een activiteit over 5 maanden staat in de lijst. Geldt voor mobiel en iPad.
- [ ] **C2** Per huisactiviteit **"Voor wie"**: standaard alle actieve huisgenoten, door de admin aan te passen naar een selectie (aanvinklijst met "Iedereen" bovenaan) — *klaar als:* een activiteit voor 3 mensen alleen bij die 3 een pop-up, meldingen en aanwezigheidsvraag geeft; anderen zien hem wel in de agenda met "Voor: …".
- [ ] **C3** Alleen de admin voegt huisactiviteiten toe en wijzigt ze (zoals nu), uitzondering E9 (datumprikker).
- [ ] **C4** Admin kan de **datum (en tijd) van een huisactiviteit wijzigen** — *klaar als:* na opslaan staat de activiteit op de nieuwe datum en krijgt iedere genodigde een melding "Datum gewijzigd: <titel> is verplaatst naar <nieuwe datum>" (zie D).
- [ ] **C5** Bij een datumwijziging **vervallen de aanwezigheidsantwoorden** van die activiteit; iedereen krijgt de pop-up opnieuw en de herinneringstermijn van 7 dagen begint opnieuw.
- [ ] **C6** Bij elke activiteit in de agenda zie je: wie komt (ja), wie niet (nee) en wie nog niet heeft geantwoord, en jouw eigen antwoord, dat je hier altijd kunt wijzigen (Ja/Nee) zolang de activiteit nog niet voorbij is.

### D. Aanwezigheid en meldingen
- [ ] **D1** **Pop-up bovenaan het beginscherm** van de mobiele weergave (tab Huistaken/"Mijn taak") voor elke komende huisactiviteit waarvoor jij bent uitgenodigd en nog niet hebt geantwoord: titel, datum/tijd, knoppen **Ja, ik ben erbij** / **Nee**. Het is een kaart bovenaan de pagina, **geen** blokkerend venster: alle andere functies blijven bruikbaar — *klaar als:* je kunt scrollen, tabs wisselen en afvinken terwijl de kaart er staat.
- [ ] **D2** Na Ja of Nee verdwijnt de pop-up meteen voor die activiteit (en blijft weg na herladen). Meerdere open activiteiten: één kaart per activiteit of een stapel met "1 van 3", eerstvolgende bovenaan.
- [ ] **D3** De pop-up verschijnt alleen voor ingelogde huisgenoten op mobiel, niet op de iPad en niet in de MacBook-weergave. Na de start van een activiteit verdwijnt de vraag.
- [ ] **D4** **Nieuwe huisactiviteit** → elke genodigde krijgt een melding ("Nieuwe huisactiviteit: <titel> op <datum>. Ben je erbij?").
- [ ] **D5** **Herinnering na 7 dagen:** wie 7 dagen na de uitnodiging (of na de laatste datumwijziging) nog niet heeft geantwoord, krijgt **één** herinnering, alleen als de activiteit nog niet begonnen is.
- [ ] **D6** **Kanaal:** pushmelding; wie geen push-abonnement heeft maar wel een e-mailadres, krijgt dezelfde melding per mail (afzender `GMAIL_USER`). Geen push en geen e-mail → alleen de pop-up in de app.
- [ ] **D7** Meldingen gaan nooit dubbel (log per melding/huisgenoot/activiteit) en niet naar inactieve huisgenoten.
- [ ] **D8** De dagelijkse controle voor herinneringen (D5, E7) draait via de bestaande GitHub Actions-workflow `.github/workflows/huistaken-meldingen.yml`, uitgebreid met een dagelijkse run (rond 10:00 Amsterdam), met `CRON_SECRET`. Vercel Cron wordt niet gebruikt (staat uit tot livegang).

### E. Datumprikker (zoals datumprikker.nl)
- [ ] **E1** In het tabblad **Agenda** (mobiel) een onderdeel **Datumprikker** met een overzicht van open en afgesloten prikkers waarvoor je bent uitgenodigd, en een knop **Nieuwe datumprikker**. Op de iPad en MacBook alleen-lezen zichtbaar (MacBook/admin mag ook verwijderen).
- [ ] **E2** Iedere ingelogde huisgenoot kan een prikker maken met: titel (verplicht), omschrijving, locatie, **meerdere datumopties** (minstens 2, elk met optionele begin-/eindtijd, toe te voegen via een kalender), **voor wie** (standaard iedereen, aan te passen) en een optionele **deadline**.
- [ ] **E3** Bij het aanmaken krijgt elke genodigde een melding (kanaal zoals D6): "<naam> heeft een datumprikker gemaakt: <titel>. Geef je beschikbaarheid door."
- [ ] **E4** Genodigden geven per datumoptie **Ja / Misschien / Nee** op, met een optionele opmerking, en kunnen dat wijzigen tot de prikker is afgesloten.
- [ ] **E5** **Overzicht** zoals datumprikker.nl: een tabel met huisgenoten tegen datumopties (vinkje/vraagteken/kruis), per optie het aantal Ja en Misschien, en de **beste datum gemarkeerd** (meeste Ja, bij gelijkstand meeste Misschien). Wie nog niet reageerde staat er apart bij.
- [ ] **E6** De maker kan de prikker bewerken (opties toevoegen/verwijderen; bij verwijderen vervallen de antwoorden op die optie), sluiten of verwijderen.
- [ ] **E7** Herinnering: is er een deadline, dan krijgt wie nog niet reageerde **één** herinnering 1 dag vóór de deadline. Na de deadline kan niemand meer antwoorden, alleen de maker kan nog een datum kiezen.
- [ ] **E8** De maker **kiest de definitieve datum** → de prikker sluit en elke genodigde krijgt een melding "Datum gekozen voor <titel>: <datum>".
- [ ] **E9** Na het kiezen kan de maker met één knop **"Zet in de agenda als huisactiviteit"** een huisactiviteit maken met titel, omschrijving, locatie, datum/tijd en dezelfde genodigden. Die activiteit volgt daarna alle regels van C en D (melding D4, aanwezigheid D1). Alleen de maker van die prikker (of de admin) mag dit; daarna kan alleen de admin de activiteit wijzigen. Antwoorden "Ja" op de gekozen datum worden **niet** automatisch aanwezigheid; iedereen geeft opnieuw Ja/Nee op.

### F. Turven voor een huisactiviteit
- [ ] **F1** Op de turfpagina (mobiel en iPad) een optie **Turven voor huisactiviteit**: kies een huisactiviteit en het **aantal biertjes** (product Bier), bevestig — *klaar als:* de turf is opgeslagen met koppeling aan de activiteit, de voorraad Bier gaat omlaag, en er is een ongedaan-maken zoals bij gewone turfs.
- [ ] **F2** Kiesbare activiteiten: alle activiteiten van vandaag, en van gisteren zolang het nog vóór 05:00 is. Een huisactiviteit **duurt tot 05:00 de volgende ochtend** (de dag na de activiteitsdatum).
- [ ] **F3** De app **onthoudt de laatst geturfde activiteit** (mobiel per ingelogde huisgenoot, iPad per toestel) en toont die als **suggestie** bovenaan bij de volgende keer turven voor een huisactiviteit. Na 05:00 de dag na de activiteit verschijnt de suggestie niet meer.
- [ ] **F4** **Kosten:** biertjes voor een huisactiviteit tellen niet op de eigen rekening van wie turft, maar worden **gedeeld door de deelnemers die "Ja" zeiden**. Heeft niemand Ja gezegd, dan door alle genodigden. Verdeling in centen, het restje eerlijk verdeeld (som klopt altijd tot op de cent). De verdeling gebeurt bij de maandafsluiting, op basis van de antwoorden op dat moment.
- [ ] **F5** In het maandoverzicht, de fiscus-mail aan Sophie en de persoonlijke maandmail staat per huisgenoot het aandeel huisactiviteiten **apart** vermeld (bijv. "Huisavond 12 dec: 4 biertjes gedeeld, jouw deel € 0,87") en opgeteld in het totaalbedrag. Het jaaroverzicht telt deze biertjes in een eigen regel "Huisactiviteiten".
- [ ] **F6** Bestaand turven, voorraad, jaaroverzicht en maandafsluiting blijven verder werken zoals nu; bestaande tests blijven groen en er komen tests bij voor de kostenverdeling (o.a. 0 deelnemers, afronding, ongedaan gemaakte turfs).

### L. Livegang (uit `../fixes-ronde-2/22-uitgeschakeld-tot-livegang.md`)
Code- en controlewerk doet deze ronde; de stappen die alleen Josse kan doen komen in `docs/r01-7-handmatig.md`, één stap tegelijk, in de volgorde van hoofdstuk B van lijst 22. **Niets aan- of uitzetten zonder Josse's akkoord.**
- [ ] **L1** Ronde-2-code + deze ronde staan live op `main` en productie is opnieuw gebouwd (nieuwe `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `VAPID_SUBJECT` actief).
- [ ] **L2** Testdata opruimen: de turf-regels, testactiviteiten, testprikkers, ruilverzoeken en mail-logs uit het testen worden in de review opgesomd; alleen weggehaald na Josse's ja, alleen `sd_`-tabellen.
- [ ] **L3** Crashfix bevestigd op productie: inloggen, account aanmaken, ICS-feed en meldingen zonder 500.
- [ ] **L4** Accounts voor alle 11 huisgenoten (A4 uit lijst 22); iedereen heeft ingelogd.
- [ ] **L5** Testmail vanaf `huizesimba2@gmail.com` ontvangen (maandafsluiting → "Persoonlijke mails opnieuw" op een (test)maand, let op spam).
- [ ] **L6** Iedereen zet meldingen aan op zijn telefoon (iPhone: eerst "Zet op beginscherm"); testmelding uit Instellingen komt aan.
- [ ] **L7** Huis-iPad ingesteld ("Dit is de huis-iPad" → admin-login) en Josse's ICS-link toegevoegd aan zijn agenda.
- [ ] **L8** Vercel Cron weer aan (Settings → Cron Jobs → Enable) en de eerstvolgende run gecontroleerd.
- [ ] **L9** Opruimen: oud app-wachtwoord "Huize Simba" intrekken na geslaagde testmail; Redirect URLs in Supabase toegevoegd (B2) en studiewebsite ongewijzigd; besluit of de Preview-login weer aan moet.

## Bijzondere situaties
- Geen internet op mobiel bij antwoorden in de pop-up → duidelijke foutmelding, pop-up blijft staan; niets stil verloren.
- Admin verwijdert een activiteit → pop-ups en geplande herinneringen vervallen. Heeft de activiteit al turfs, dan kan hij niet verwijderd worden en ziet de admin waarom (zo verdwijnen er geen kosten).
- Genodigden aangepast na aanmaken → nieuwe genodigden krijgen de melding (D4) en de pop-up; verwijderde genodigden niet meer.
- Huisgenoot zonder account/e-mail → ziet alles op de iPad, krijgt geen meldingen; geen fout.
- Twee mensen tegelijk antwoorden of turven → geen dubbele of verloren gegevens (realtime blijft werken).
- Datumprikker zonder deadline → geen herinnering; maker kan altijd sluiten.
- Turven voor een activiteit om 04:59 telt mee; om 05:00 kan die activiteit niet meer gekozen worden.
- Tijdzone overal Europe/Amsterdam, ook rond zomer-/wintertijd.

## Stijl
- Bestaande "Warm Huisbord"-stijl, donker en licht thema; agenda in de bestaande Apple Agenda-stijl.
- Pop-up als rustige kaart bovenaan, geen fel rood of schreeuwerige banner; goed leesbaar in beide thema's.
- Datumprikker-tabel moet op 390 px breed werken (horizontaal scrollen binnen de tabel mag, de pagina zelf niet).
- Gebruik bij het ontwerpen van alle nieuwe en gewijzigde schermen de skill **apple-design** (in Antigravity geïnstalleerd), binnen de bestaande huisstijl.

## Niet doen (buiten deze ronde)
- Vaste ruil Aimee ↔ Sophie niet aanpassen (heeft een reden; zie `../12-rapport-restyle-en-huistaken.md`).
- Geen Supabase Site URL of andere Auth-instellingen wijzigen; geen niet-`sd_`-objecten.
- Vercel Cron niet aanzetten; productie niet los deployen.
- Geen functies toevoegen die hier niet staan (ideeën → "Suggesties" in het rapport).

## Technische keuzes (door Claude)
- **Stack:** bestaande vanilla JS (`public/js`), Vercel serverless (`api/`, CommonJS) en Supabase; niets nieuws introduceren.
- **Data:** Supabase, prefix `sd_`, RLS aan. Nieuwe tabellen voor genodigden/aanwezigheid, datumprikkers (prikker, opties, antwoorden), meldingenlog; turf-koppeling aan activiteit additief (nieuwe kolom of koppeltabel). Schrijfrechten voor aanwezigheid en prikker-antwoorden alleen voor de eigen huisgenoot (via `sd_huisgenoot_accounts`), bij voorkeur via RPC's. Alles in `supabase/migration_r01.sql`.
- **Meldingen:** bestaande `_push-helper.js` + nodemailer; dagelijkse run via GitHub Actions (D8).
- **Geheimen nodig:** geen nieuwe; bestaande `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `VAPID_*`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`.
- **Controles die Claude Code zeker doet:** alle tests groen (incl. api-laadtest en nieuwe kostenverdelingstests); migratie idempotent (twee keer draaien zonder fout) en RLS op elke nieuwe tabel; niet-admin kan geen activiteit maken/wijzigen en geen andermans antwoord zetten; pop-up blokkeert niets; meldingen niet dubbel; maandafsluiting met activiteit-turfs klopt tot op de cent; screenshots op 390×844, iPad en 1440×900 in donker en licht; geen console-errors; cron-status vóór merge.

## Wat Josse (misschien) zelf moet doen
- Redirect URLs toevoegen in Supabase (lijst volgt uit B2).
- De livegang-stappen L4–L9 die een mens nodig hebben (via `docs/r01-7-handmatig.md`).
