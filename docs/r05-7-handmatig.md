# Handmatige stappen ronde 05: meldingenlijst, agenda-koppeling en meldingen testen

*Wat Claude Code al gedaan heeft: migratie uitgevoerd, ronde 05 gemerged en live, één testmelding naar alleen Josse gestuurd (server zegt: verstuurd naar 1 toestel), en op jouw verzoek de meldingstijden aangepast: geen herinnering meer voor huisactiviteiten, datumprikker om 17:00, Vercel Cron toegevoegd en de GitHub-planning gelijkgezet.*

## Stap 1: Testmelding en meldingenlijst op je telefoon
- **Waarom:** controleren dat de testmelding (H3) echt op je telefoon binnenkwam en dat het belletje werkt.
- **Waarom de AI dit niet kon:** Claude Code kan je telefoon niet zien.
- **Wat doen:**
  1. Kijk of je rond het moment van de controle de melding "Testmelding Huize Simba" kreeg.
  2. Open de app op je telefoon (eventueel twee keer sluiten en openen, zodat de nieuwe versie laadt).
  3. Tik rechtsboven op het belletje.
- **Gelukt als:** je een lijst met je laatste meldingen ziet, met bovenaan de testmelding, en een tik op een huistaakmelding je naar Taken brengt.

## Stap 2: Vercel Cron aanzetten
- **Waarom:** de meldingen gaan dan op tijd: om 10:00 verjaardagen, om 17:00 de huistaken (maandag, dinsdag, vrijdag) en "datumprikker sluit morgen". GitHub start de runs vaak uren te laat; GitHub blijft als reserve draaien.
- **Waarom de AI dit niet kon:** Vercel Cron staat voor het hele project uit (sinds ronde 01, voor de maandafsluiting). Aanzetten kan alleen in het Vercel-dashboard, en Claude Code is daar niet ingelogd.
- **Is dit veilig voor de maandafsluiting?** Ja. Die heeft Claude Code uit de planning gehaald, dus die gaat niet mee aan.
- **Wat doen:**
  1. Ga naar vercel.com → project **studentenhuis-dashboard** → **Settings** → **Cron Jobs**.
  2. Klik op **Enable Cron Jobs**.
- **Gelukt als:** je daar twee taken ziet, allebei naar `/api/notifications/cron`: `0 9 * * *` en `0 16 * * *`. En geen `/api/monthly-close`.

## Daarna
Klaar: ronde 05 is de laatste fase van het plan uit ronde 03.
