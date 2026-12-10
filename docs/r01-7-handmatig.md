# Handmatige stappen ronde 01: livegang Huize Simba

*Wat Claude Code al gedaan heeft: migratie `migration_r01.sql` uitgevoerd op Supabase, Vercel Cron (maandafsluiting) uitgezet op jouw akkoord, een veiligheidslek in de meldingen gedicht, `ronde-2` en ronde 01 gemerged naar `main` en productie opnieuw gebouwd (nieuwe mailinstellingen zijn nu actief). Testdata hoefde niet weg: er staan alleen 2 turfs die al ongedaan zijn gemaakt.*

Doe de stappen in deze volgorde. Een stap tegelijk.

## Stap 1: Redirect URLs toevoegen in Supabase
- **Waarom:** zonder deze adressen weigert Supabase de link in de "Wachtwoord vergeten?"-mail.
- **Waarom de AI dit niet kon:** dit is een Auth-instelling van het gedeelde Supabase-project; die past alleen jij aan (afspraak, want de studiewebsite gebruikt hetzelfde project).
- **Wat doen:**
  1. Ga naar supabase.com → project `tzqeokyogankvajfehul` → **Authentication** → **URL Configuration**.
  2. Laat **Site URL** staan zoals hij is. Niet wijzigen.
  3. Klik bij **Redirect URLs** op **Add URL** en voeg deze drie toe (één per keer):
     - `https://studentenhuis-dashboard.vercel.app/**`
     - `https://studentenhuis-dashboard-*-jpvandermast.vercel.app/**` (alle Preview-links)
     - `http://localhost:3000/**`
  4. Klik **Save**.
- **Gelukt als:** de drie adressen in de lijst staan en de Site URL hetzelfde is als ervoor. Open je studiewebsite even en log in: die werkt nog zoals altijd.

## Stap 2: Accounts aanmaken voor de andere 10 huisgenoten
- **Waarom:** nu heeft alleen Josse een account; de anderen kunnen nog niet inloggen.
- **Waarom de AI dit niet kon:** daarvoor moet je inloggen als admin (`huizesimba1@gmail.com`), en dat wachtwoord heeft alleen jij.
- **Wat doen:**
  1. Open op de MacBook https://studentenhuis-dashboard.vercel.app → **Admin login (MacBook)** → log in als admin.
  2. Ga naar het tabblad **Huisgenoten**.
  3. Klik bij elke huisgenoot met "nog geen account" op **Account aanmaken**. Vul een e-mailadres in als je dat hebt (dan werkt "Wachtwoord vergeten?" en krijgen ze mails als ze geen pushmeldingen aanzetten).
  4. Test bij één huisgenoot **Wachtwoord terugzetten** → bevestig. Het wachtwoord wordt `huizesimba`.
  5. Laat iedereen één keer inloggen op zijn telefoon met zijn naam en `huizesimba`, en daarna zelf een eigen wachtwoord kiezen in **Instellingen**.
- **Gelukt als:** niemand staat nog grijs op het inlogscherm, en iedereen is één keer ingelogd.

## Stap 3: Testmail vanaf huizesimba2@gmail.com
- **Waarom:** controleren dat de nieuwe mailinstellingen werken voordat de maandafsluiting weer aangaat.
- **Waarom de AI dit niet kon:** de mail komt in jouw inbox; alleen jij kunt zien of hij aankomt (en of hij in spam belandt).
- **Wat doen:**
  1. Zorg dat je op je eigen telefoon (nog) **geen** pushmeldingen aan hebt staan; dan krijg je de melding per mail.
  2. Log op de MacBook in als admin → tabblad **Agenda** → maak een activiteit "Testmail" voor morgen, en zet **Voor wie** op alleen **Josse**.
  3. Kijk in je mail (ook in spam) of er een mail "Huize Simba – Nieuwe huisactiviteit: Testmail" binnenkomt van `huizesimba2@gmail.com`.
  4. Verwijder daarna de activiteit "Testmail" weer.
- **Gelukt als:** de mail is binnen en de afzender is `huizesimba2@gmail.com`.

## Stap 4: Meldingen aanzetten op alle telefoons
- **Waarom:** anders krijgt niemand pushmeldingen (herinneringen, nieuwe activiteiten, datumprikkers).
- **Waarom de AI dit niet kon:** dit moet iedereen op zijn eigen telefoon doen.
- **Wat doen:**
  1. iPhone: open de app in Safari → **Deel** → **Zet op beginscherm**, en open de app daarna via het icoon.
  2. In de app: **Instellingen** → **Meldingen aanzetten** → **Sta toe**.
  3. Druk op **Testmelding sturen**.
- **Gelukt als:** iedereen de testmelding krijgt.

## Stap 5: Huis-iPad instellen en jouw agenda-link toevoegen
- **Waarom:** de iPad hoort in de iPad-weergave te staan; jouw ICS-link zet huistaken en activiteiten in je eigen agenda.
- **Waarom de AI dit niet kon:** iets fysieks op de iPad en in jouw agenda-app.
- **Wat doen:**
  1. Op de huis-iPad: open de app → **Dit is de huis-iPad** → log één keer in als admin. De iPad logt daarna zelf weer uit als admin.
  2. Op je telefoon: **Instellingen** → **Kopieer link** bij de agenda-link (ICS) → voeg hem toe in Apple Agenda (Instellingen → Agenda → Accounts → Voeg account toe → Overige → Voeg agenda-abonnement toe).
- **Gelukt als:** de iPad toont de 4 pagina's (Turven, Huistaken, Agenda, Instellingen) en je huistaken staan in je eigen agenda.

## Stap 6: Vercel Cron (maandafsluiting) weer aanzetten
- **Waarom:** de maandafsluiting op de 1e van de maand gebeurt dan weer automatisch.
- **Waarom de AI dit niet zelf deed:** de afspraak is dat dit pas aangaat als jij stap 1–5 klaar hebt; dat moment bepaal jij.
- **Wat doen:** zeg in Claude Code: *"Zet de maandafsluiting van studentenhuis-dashboard aan."* (Bijgewerkt 10 dec 2026: Vercel Cron staat sinds ronde 05 aan voor de meldingen; de maandafsluiting is daarom uit `vercel.json` gehaald en moet daar weer in, met schema `0 1 1 * *`. De knop in Vercel aanzetten is niet meer genoeg.)
- **Gelukt als:** de cron "aan" staat. De eerstvolgende run is 1 januari 02:00; kijk die ochtend of het maandoverzicht van december binnen is.

## Stap 7: Opruimen
- **Waarom:** oude toegang weghalen.
- **Waarom de AI dit niet kon:** dit gebeurt in jouw Google-account.
- **Wat doen:**
  1. Ga in het **oude** Google-account naar myaccount.google.com → **Beveiliging** → **App-wachtwoorden** → verwijder **"Huize Simba"**. Doe dit pas als de testmail in stap 3 gelukt is.
  2. Beslis of Preview-links weer achter een Vercel-login moeten. Nu kan iedereen met de link een Preview openen (handig om te testen; de app vraagt zelf om inloggen). Wil je het weer dicht, zeg het tegen Claude Code.
- **Gelukt als:** het oude app-wachtwoord is weg.

## Daarna
Klaar: de app is live in gebruik. Nieuwe wensen bespreek je in Claude chat (skill app-uitwerken) als ronde 02.
