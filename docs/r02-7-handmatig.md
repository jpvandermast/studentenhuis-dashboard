# Handmatige stappen ronde 02: fixes, agenda voor iedereen, voorraad aan/uit, Anytimers en Bak-tijden

*Wat Claude Code al gedaan heeft: alles gecontroleerd (lokaal op een kopie van de database en in de browser als telefoon, iPad en MacBook), 3 kleine fouten opgelost en naar de branch gepusht. De migratie op de echte database volgt zodra Josse daar in Claude Code akkoord op geeft (stap 0).*

## Stap 0: akkoord geven voor de migratie
- **Waarom:** de nieuwe onderdelen (Anytimers, Bak-tijden, voorraad aan/uit) hebben nieuwe tabellen nodig in Supabase.
- **Waarom de AI dit niet kon:** de veiligheidscontrole van Claude Code vraagt jouw akkoord voordat er iets in de gedeelde database verandert.
- **Wat doen:** zeg in Claude Code "ja, voer de migratie uit". Claude Code doet de rest.
- **Gelukt als:** Claude Code meldt dat de migratie twee keer zonder fouten is gedraaid.
- **Goed om te weten:** na de migratie staat voorraad bijhouden **uit**, ook in de huidige app op de telefoons. Turven gaat gewoon door, alleen de voorraad telt niet meer af.

## Stap 1: de preview bekijken
- **Waarom:** de eisen zeggen "eerst preview": jij beslist of het live mag.
- **Waarom de AI dit niet kon:** inloggen met jouw account en kijken op je eigen iPhone kan alleen jij.
- **Wat doen:**
  1. Open op je iPhone in Safari: https://studentenhuis-dashboard-git-r02-uitbreiding-jpvandermast.vercel.app/ en log in.
  2. Kijk of de bovenkant onder de tijd/batterij begint en of er onder de onderbalk geen lege strook zit.
  3. Turven: wissel tussen Bier en Apple Bandit; de grote knop moet meteen meewisselen. Het icoon van Turven is een biertje.
  4. Tik bovenaan op **Anytimers** en **Bak-tijden** en probeer ze uit (een test-anytimer kun je daarna verwijderen, een testtijd ook).
  5. Agenda: tik **+ Activiteit toevoegen**. Let op: als je echt opslaat, krijgen de uitgenodigden een melding. Kies bij "Voor wie" dus alleen jezelf als je wilt testen.
  6. Op de MacBook (admin): bekijk de tabbladen **Anytimers**, **Bak-tijden** en bij **Producten** de schakelaar "Voorraad bijhouden".
  7. Op de iPad (of in de browser met apparaat "iPad" in Instellingen): Turven → Bak-tijden → **Tijd invoeren**, en Anytimers → tik op je naam.
- **Gelukt als:** alles werkt zoals verwacht. Iets raars? Beschrijf het in Claude Code.

## Stap 2: fiscus-mailadres controleren
- **Waarom:** de maandmail gaat nu naar Lars. Het adres staat in Vercel bij `MAIL_TO`, en zonder adres wordt de maandmail overgeslagen.
- **Waarom de AI dit niet kon:** de waarde staat versleuteld in Vercel en alleen jij weet het adres van Lars. `MAIL_TO` is vandaag al aangepast; als jij dat was, is dit al klaar.
- **Wat doen:**
  1. Ga naar vercel.com → project **studentenhuis-dashboard** → **Settings** → **Environment Variables**.
  2. Kijk bij `MAIL_TO` of daar het e-mailadres van Lars staat (Production én Preview). Zo niet: **Edit** → adres van Lars → **Save**.
- **Gelukt als:** `MAIL_TO` bevat het adres van Lars.

## Stap 3: de stand van het whiteboard invoeren
- **Waarom:** de app begint met nul anytimers; jij zet de huidige stand erin.
- **Waarom de AI dit niet kon:** de eisen zeggen dat jij dit doet (alleen jij kent de juiste stand).
- **Wat doen:** kan na stap 0 al op de preview of later op de live app: MacBook → Admin → **Anytimers** → per houder (rij) en "op wie" (kolom) met + en − het aantal zetten.
- **Gelukt als:** de tabel klopt met het whiteboard.

## Daarna
Zeg in Claude Code: **"merge ronde 02"**. Dan zet Claude Code alles live.
