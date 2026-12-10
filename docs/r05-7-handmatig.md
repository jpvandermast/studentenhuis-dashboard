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
- **Waarom:** GitHub start de geplande runs tot 12 uur te laat. Op maandag 7 december kwam "Huistaak vandaag" om 21:32 binnen in plaats van 09:00, en de dinsdagherinnering om 21:14 in plaats van 12:00.
- **Waarom de AI dit niet kon:** in de eisen staat dat de live planning niet zonder jouw akkoord aangepast mag worden.
- **Wat doen:** kies één van deze opties en zeg het tegen Claude Code:
  1. **Vercel Cron erbij (advies):** Vercel roept de meldingen zelf aan op maandag 09:00, dinsdag 12:00, vrijdag 09:00 en elke dag 10:00 (Vercel kan tot een uur later zijn). GitHub blijft als reserve draaien. Dubbele meldingen kunnen niet: de app onthoudt wat al verstuurd is. Claude Code kan dit helemaal zelf doen.
  2. **Laten zoals het is:** meldingen blijven vaak 's avonds komen.
- Vertel er meteen bij of de dinsdagherinnering op **dinsdag 12:00** blijft of naar **maandagavond** moet (H1).
- **Gelukt als:** je keuze aan Claude Code is doorgegeven.

## Daarna
Klaar: ronde 05 is de laatste fase van het plan uit ronde 03.
