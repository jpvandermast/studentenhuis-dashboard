# Opdracht voor Antigravity: ronde 01, fixes, agenda met aanwezigheid, datumprikker, turven voor huisactiviteit en livegang

Je bent mijn ontwerper, architect en ontwikkelaar. Ik heb beschreven wát ik wil. Het uitdenkwerk is voor jou. Leg je keuzes kort uit in gewoon Nederlands; ik ben geen ervaren programmeur.

## Lees eerst
1. `AGENTS.md`
2. `docs/r01-1-eisen.md`: **dit is de maatstaf.** Bij twijfel gaat dit voor.
3. `docs/r00-crashfix-claude-code.md` (wat Claude Code al gedaan heeft: crash `web-push` opgelost, api-laadtest, Preview zonder login). Niet opnieuw doen.
4. `../fixes-ronde-2/21-briefing-voor-claude-chat.md` (hoofdstuk 2 en 3) en `../fixes-ronde-2/22-uitgeschakeld-tot-livegang.md`.
5. `../17-rapport-ronde-2.md`, `../README.md` en de code in `public/js/` (vooral `agenda.js`, `app.js`, `huistaken.js`, `admin.js`, `macbook.js`, `settings.js`, `api.js`, `voorraad.js`, `jaaroverzicht.js`), `api/`, `supabase/` en `tests/`.

## Uitgangspunten
- Werk op een **nieuwe branch `r01-agenda-prikker-fixes`** vanaf de **laatste `ronde-2`** (`git fetch` eerst; de crashfix van Claude Code moet erin zitten). **Niet vanaf `main`.** Niet mergen naar `main` of `ronde-2`, geen force-push, geen productie-deploy. Claude Code controleert en merget.
- Bouw voort op de bestaande code, stijl en data. Gooi niets weg wat werkt.
- Supabase is gedeeld met mijn studiewebsite: alleen objecten met prefix `sd_`, migraties additief en idempotent in **`supabase/migration_r01.sql`** (nieuw bestand; de ronde-2-migratie is al uitgevoerd, niet aanpassen), RLS aan op elke nieuwe tabel, geen Auth-instellingen (ook niet de Site URL) of andere tabellen aanraken. **Voer de migratie niet uit op de echte database.**
- Geen geheimen in de repo. Er zijn geen nieuwe env-variabelen nodig; komt er toch een bij, alleen de naam in `.env.example`.
- Gebruik voor het ontwerp van alle nieuwe en gewijzigde schermen de skill **apple-design**, binnen de bestaande Warm Huisbord-stijl en Apple Agenda-stijl.
- Vercel Cron blijft uit; gebruik voor dagelijkse meldingen de GitHub Actions-workflow (eis D8).
- **Ik ben er niet bij.** Stel geen vragen en wacht nergens op. Probeer alles eerst zelf; wat echt niet lukt, zet je onder "Kon ik niet" in het rapport en je gaat door. Probeer een probleem maximaal drie keer.
- **Uitvoering: in één keer.** Bouw de onderdelen hieronder in volgorde en rond elk onderdeel af (testen, committen, pushen, rapport bijwerken) voordat je aan het volgende begint. Ga door tot alles af is.

## Wat je bouwt

### Onderdeel 1: fixes (eisen B1–B5)
- B1: "Wachtwoord vergeten?" op het inlogscherm. Voor een huisgenoot op naam: zoek het e-mailadres op zoals de bestaande login dat doet (niet in de browser blootgeven aan iedereen; via de bestaande `api/auth/login`-aanpak of een nieuwe api-route). `redirectTo` = `window.location.origin` (+ pad). Vang het herstel-event van Supabase (`PASSWORD_RECOVERY`) af en toon een scherm "Nieuw wachtwoord instellen" dat `updateMyPassword()` gebruikt.
- B2: zet de exacte Redirect URLs in je rapport onder "Voor Josse".
- B3: nieuwe route `api/admin/reset-password.js` (zelfde patroon als `create-account.js`: admin-check via `sd_admins`, service-key). Knop met bevestiging in MacBook → Huisgenoten & accounts.
- B4: teksten met afzender aanpassen; `huizesimba1` blijft alleen als admin-login.
- B5: `create-account` testen (lokaal met een mock of op de Preview).

### Onderdeel 2: agenda en aanwezigheid (eisen C1–C6, D1–D8)
- Haal de 60-dagengrens in `agenda.js` weg voor huisactiviteiten (huistaken mogen een redelijke grens houden).
- Datamodel: genodigden per activiteit (standaard alle actieve huisgenoten; bestaande activiteiten zonder genodigden = iedereen), antwoord ja/nee met tijdstip, en een tijdstip `uitgenodigd_op`/`datum_gewijzigd_op` voor de 7-dagenherinnering. Bij datumwijziging antwoorden laten vervallen (C5).
- Admin-formulier (MacBook en waar de admin nu activiteiten beheert): veld "Voor wie" (aanvinklijst, "Iedereen" standaard) en datum/tijd wijzigen.
- Pop-up: kaart bovenaan de tab Huistaken ("Mijn taak") op mobiel, niet-blokkerend, zie D1–D3.
- Meldingen: nieuwe activiteit, datum gewijzigd, herinnering na 7 dagen. Push via `_push-helper.js`, anders mail via nodemailer (`GMAIL_USER`); log in een nieuwe `sd_`-tabel zodat niets dubbel gaat. Breid `.github/workflows/huistaken-meldingen.yml` uit met een dagelijkse run (08:00 en 09:00 UTC, de route bepaalt zelf of het 10:00 Amsterdam is, zoals de bestaande runs) die een nieuwe of bestaande route met `CRON_SECRET` aanroept.

### Onderdeel 3: datumprikker (eisen E1–E9)
- Kijk naar de functies van https://datumprikker.nl/ (prikker aanmaken met meerdere datumopties, beschikbaarheid ja/misschien/nee per optie, overzichtstabel, beste datum, deadline/herinnering, definitieve datum kiezen) en bouw die na in de huisstijl, als onderdeel van de agendapagina.
- Datamodel: prikker, opties, antwoorden (per huisgenoot per optie), genodigden. RLS: iedereen leest prikkers waarvoor hij genodigd is; alleen de maker bewerkt/sluit/verwijdert; alleen de eigen huisgenoot zet zijn eigen antwoorden; admin mag verwijderen.
- E9: "Zet in de agenda als huisactiviteit" mag alleen de maker of admin; dit gebruikt een RPC die de activiteit aanmaakt met dezelfde genodigden en daarna de normale meldingen (D4) laat uitgaan.

### Onderdeel 4: turven voor huisactiviteit (eisen F1–F6)
- Turfpagina mobiel en iPad: knop/sectie "Turven voor huisactiviteit" → kies activiteit (alleen binnen het venster van F2, suggestie F3 bovenaan) → aantal biertjes → bevestigen. Gebruik de bestaande turflogica (offline-wachtrij, ongedaan maken, voorraad) en koppel de turf aan de activiteit (additief: nieuwe kolom op `sd_turven` of koppeltabel; leg je keuze uit).
- "Laatst geturfde activiteit" onthouden: mobiel per huisgenoot (lokaal of in de database, leg uit), iPad per toestel (`localStorage` met try/catch).
- Kostenverdeling bij maandafsluiting (`api/monthly-close.js` en de RPC's die het overzicht maken): per activiteit totaal = aantal × prijs, verdeeld over deelnemers met Ja (anders alle genodigden), in centen met eerlijke restverdeling. Apart tonen in fiscus-mail, persoonlijke mail en maandoverzicht; eigen regel in het jaaroverzicht. Schrijf tests.

### Onderdeel 5: livegang voorbereiden (eisen L1–L9)
- Je zet zelf niets aan of uit. Controleer dat alles in de code klaar is voor de livegang (ook dat de cron-instelling in `vercel.json` blijft staan) en zet in je rapport onder "Voor Josse / livegang" de stappen L1–L9 met wat jij al hebt gecontroleerd. Claude Code maakt daar later `docs/r01-7-handmatig.md` van.
- Maak een lijstje van testdata die je op de Preview hebt aangemaakt (voor L2).

## Niet doen
- Niets bouwen wat niet in de eisen staat (ideeën → "Suggesties" in het rapport).
- Geen tests aanpassen of verwijderen om ze groen te krijgen.
- Vaste ruil Aimee ↔ Sophie niet aanraken. Geen Supabase Auth-instellingen. Geen Vercel-instellingen wijzigen. Vercel Cron niet aanzetten.
- Geen echte meldingen of mails naar huisgenoten sturen tijdens het testen; test met Josse's eigen huisgenoot of met mocks.

## Testen
- `node --test tests/` (of het bestaande testcommando) groen, inclusief de api-laadtest van Claude Code en nieuwe tests voor kostenverdeling, 05:00-venster, pop-up-logica en meldingen-zonder-dubbel.
- Migratie: syntaxis controleren en idempotent schrijven (`IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP POLICY IF EXISTS`).
- Browser-agent: elk gewijzigd scherm op 390×844 (mobiel), 1024×768 (iPad) en 1440×900 (MacBook), in donker en licht; 0 console-errors, geen horizontale scroll van de pagina; screenshots in `docs/screenshots/r01/`.

## Afronden
1. Eerst je plan in `docs/r01-3-plan.md` (datamodel, schermen, meldingen, kostenverdeling), daarna zonder wachten doorbouwen.
2. `docs/r01-4-rapport.md` bijhouden volgens de skill app-bouwen: per eis (A t/m L) gedaan/niet gedaan met bewijs, keuzes, tests, "Kon ik niet", "Voor Josse / livegang", "Suggesties".
3. `README.md` in `app/` en `../README.md` bijwerken (status: ronde 01 gebouwd, wacht op controle Claude Code).
4. Eindigen met de korte prompt voor Claude Code.

---

## Korte prompt voor Antigravity (voor Josse)
Plakken in: **Antigravity, nieuw gesprek, map `studentenhuis-dashboard/app` geopend, model Orchestrator** — pas nadat Claude Code stap 0 (crashfix) heeft afgerond.
```
Gebruik de skills /app-bouwen en /apple-design.
Lees AGENTS.md en daarna docs/r01-2-opdracht-antigravity.md helemaal, en voer die volledig uit (uitvoering: in één keer).
Ik ben er niet bij: stel geen vragen, probeer alles eerst zelf en zet wat echt niet lukt onder "Kon ik niet".
Werk op branch r01-agenda-prikker-fixes (vanaf de laatste ronde-2), schrijf eerst docs/r01-3-plan.md en houd docs/r01-4-rapport.md bij.
Eindig met de korte prompt voor Claude Code.
```
