# Handmatige stappen ronde 05: meldingenlijst, agenda-koppeling en meldingen testen

*Wat Claude Code al gedaan heeft: migratie uitgevoerd, ronde 05 gemerged en live, GitHub-planning gecontroleerd en één testmelding naar alleen Josse gestuurd (server zegt: verstuurd naar 1 toestel).*

## Stap 1: Testmelding en meldingenlijst op je telefoon
- **Waarom:** controleren dat de testmelding (H3) echt op je telefoon binnenkwam en dat het belletje werkt.
- **Waarom de AI dit niet kon:** Claude Code kan je telefoon niet zien.
- **Wat doen:**
  1. Kijk of je rond het moment van de controle de melding "Testmelding Huize Simba" kreeg.
  2. Open de app op je telefoon (eventueel twee keer sluiten en openen, zodat de nieuwe versie laadt).
  3. Tik rechtsboven op het belletje.
- **Gelukt als:** je een lijst met je laatste meldingen ziet, met bovenaan de testmelding, en een tik op een huistaakmelding je naar Taken brengt.

## Stap 2: Kies wat er met de te late huistaakmeldingen moet gebeuren
- **Waarom:** in Beheer staan de huistaakmeldingen op 17:00, maar GitHub draait de planning om 09:00 en 12:00. Op die tijden stuurt de app nog niets. Meldingen komen alleen doordat GitHub uren te laat start: maandag 7 december om 21:32, dinsdag 8 december om 21:14.
- **Waarom de AI dit niet kon:** in de eisen staat dat de live planning niet zonder jouw akkoord aangepast mag worden.
- **Wat doen:** kies één van deze opties en zeg het tegen Claude Code:
  1. **Vercel Cron erbij (advies):** Vercel roept de meldingen zelf aan om 17:00 (huistaken op maandag, dinsdag en vrijdag) en om 10:00 (verjaardagen, activiteiten en datumprikkers). Vercel kan tot een uur later zijn. GitHub blijft als reserve draaien. Dubbele meldingen kunnen niet: de app onthoudt wat al verstuurd is. Claude Code kan dit helemaal zelf doen.
  2. **Laten zoals het is:** meldingen blijven vaak laat op de avond komen.
- Vertel er meteen bij of de tijden zo goed zijn: maandag 17:00 "Huistaak vandaag", dinsdag 17:00 herinnering, vrijdag 17:00 vuilnis (H1).
- **Gelukt als:** je keuze aan Claude Code is doorgegeven.

## Daarna
Klaar: ronde 05 is de laatste fase van het plan uit ronde 03.
