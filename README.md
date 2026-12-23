# studentenhuis-dashboard (Huize Simba)

Dashboard en huisapp voor studentenhuis Huize Simba: turven, huistaken, agenda en meldingen, met een mobiele weergave, een huis-iPad-weergave en een MacBook-beheerweergave.

- **Ronde 07 (23 december 2026, goedgekeurd, wacht op preview):** wie drinkt mee op een huisavond, plus woonkamer en samen eten bij "Deze week". Staat op branch `r07-huisavond-drinkers`, nog niet live. `migration_r07.sql` is op 23 december uitgevoerd. Review: [`docs/r07-5-review.md`](docs/r07-5-review.md), nog te doen: [`docs/r07-7-handmatig.md`](docs/r07-7-handmatig.md). Moet vóór de maandafsluiting van 1 januari live. Eisen: [`docs/r07-1-eisen.md`](docs/r07-1-eisen.md), rapport: [`docs/r07-4-rapport.md`](docs/r07-4-rapport.md).
- **Status (23 december 2026 — r06 live):** het nieuwe ontwerp voor telefoon, huis-iPad en MacBook (leeuw-icoon, eigen kalender en tijdwiel, 6 seconden ongedaan maken, volledig beheer) staat **live op `main`**. `migration_r06.sql` is vóór de merge uitgevoerd, `migration_r06_na_live.sql` hoort direct erna. Review: [`docs/r06-5-review.md`](docs/r06-5-review.md), eisen: [`docs/r06-1-eisen.md`](docs/r06-1-eisen.md), designsysteem: [`DESIGN.md`](DESIGN.md). Nog te doen: [`docs/r06-7-handmatig.md`](docs/r06-7-handmatig.md).
- **Status (10 december 2026 — r05 live):** ronde 05 (meldingenlijst met belletje, agenda-schakelaars voor Huis en Persoonlijk, push-bewaartijd per soort, H1-tests) is gecontroleerd, `migration_r05.sql` is uitgevoerd en alles staat **live op `main`** (review: [`docs/r05-5-review.md`](docs/r05-5-review.md)). Nog te doen: [`docs/r05-7-handmatig.md`](docs/r05-7-handmatig.md) (testmelding bekijken, keuze over de te late GitHub-planning en de dinsdagtijd).
- **Status (10 december 2026 — r04 live):** ronde 04 (verjaardagen, samen eten poll, woonkamer reserveren, boodschappenlijst + koppeling met Vandaag, Agenda, Meer, huis-iPad en MacBook-admin) is gecontroleerd, de migratie `migration_r04.sql` is uitgevoerd en alles staat **live op `main`** (review: [`docs/r04-5-review.md`](docs/r04-5-review.md)).
- **Status (10 december 2026 — r03 live):** ronde 03 (fase 1: nieuwe indeling met Vandaag, Turven, Taken, Agenda, Meer; iPad 48 px + tandwiel; MacBook 4 groepen; anytimer-bord omgedraaid met volledige namen) is gecontroleerd, de eenmalige omwisseling van de anytimers is uitgevoerd en alles staat **live op `main`** (review: [`docs/r03-5-review.md`](docs/r03-5-review.md)). Volgende daarna: ronde 05 (meldingenlijst, agenda-schakelaars, meldingentests).
- **Status (7 december 2026):** ronde 02 (fixes, voorraad aan/uit, agenda voor iedereen, e-mailveld, fiscus Lars, Anytimers met "Op mij"/"Van mij", Bak-tijden, ook op de iPad; fixronde 1 voor iPhone-pop-ups en scrollen) is gemerged en **live op `main`** (review: [`docs/r02-5-review.md`](docs/r02-5-review.md), handmatig: [`docs/r02-7-handmatig.md`](docs/r02-7-handmatig.md)). Nog te doen: fiscus-mailadres `MAIL_TO` controleren en de stand van het whiteboard invoeren. Livegang-stappen van ronde 01: zie hieronder.
- **Status (1 december 2026):** ronde 2 en ronde 01 staan live op `main`. Nog te doen: de handmatige livegang-stappen in [`docs/r01-7-handmatig.md`](docs/r01-7-handmatig.md) (Redirect URLs, accounts, testmail, meldingen, iPad, cron weer aan). De Vercel Cron (maandafsluiting) staat **uit** tot stap 6 daarvan.
- **Live (`main`):** https://studentenhuis-dashboard.vercel.app
- **GitHub:** https://github.com/jpvandermast/studentenhuis-dashboard
- **Supabase:** gedeeld project `tzqeokyogankvajfehul`, alleen `sd_`-objecten

Uitgebreide uitleg en de geschiedenis van eerdere rondes staan in [`../README.md`](../README.md) (bestanden `01`–`22` in de hoofdmap).
Regels voor AI's: [`AGENTS.md`](AGENTS.md).

## Rondes
| Ronde | Wat | Status |
|---|---|---|
| r00 | Crashfix inloggen (HTTP 500 door `web-push`), Preview zonder Vercel-login, repo-basis | klaar (Claude Code) |
| r01 | Fixes, agenda met aanwezigheid, datumprikker, turven voor huisactiviteit, livegang | live; review in `docs/r01-5-review.md`, handmatige stappen in `docs/r01-7-handmatig.md` |
| r02 | Schermranden iPhone, biertje-icoon, productwissel-bug, voorraad aan/uit, agenda voor iedereen, e-mailveld, fiscus Lars, Anytimers, Bak-tijden (telefoon, iPad, admin) | live op `main` (7 dec 2026); review in `docs/r02-5-review.md` |
| r03 | Fase 1: nieuwe indeling (Vandaag, Turven, Taken, Agenda, Meer; iPad 48 px + tandwiel; MacBook 4 groepen) en anytimer-bord omgedraaid + eenmalige migratie | live op `main` (10 dec 2026); review in `docs/r03-5-review.md` |
| r04 | Verjaardagen, samen eten (poll), woonkamer reserveren, boodschappenlijst | live op `main` (10 dec 2026); review in `docs/r04-5-review.md` |
| r05 | Meldingenlijst, agenda-schakelaars, meldingen testen en bewaartijd (G1–G3, H1, H4 uit r03) | live op `main` (10 dec 2026); review in `docs/r05-5-review.md` |
| r06 | Nieuw ontwerp op telefoon, huis-iPad en MacBook, met nieuw app-icoon | live op `main` (23 dec 2026); review in `docs/r06-5-review.md`, handmatig in `docs/r06-7-handmatig.md` |
| r07 | Wie drinkt mee op een huisavond, volledige "Deze week" | goedgekeurd op `r07-huisavond-drinkers`, wacht op preview; review in `docs/r07-5-review.md` |

Rondebestanden staan in [`docs/`](docs/).

## Testen
```
npm install
npm test
```

Lokaal visueel testen met ingelogde rollen (zonder echte Supabase-verbinding):
```
node tests/mock/server.js
```
Open daarna bijvoorbeeld `http://127.0.0.1:4173/?mock_role=huisgenoot`, `?mock_role=huisgenoot_nieuw`, `?mock_role=huisgenoot_inactief`, `?mock_role=ipad` of `?mock_role=admin` (eventueel met `&theme=light`). De mock-server ondersteunt ook de meldingenlijst en de live `.ics`-feed (`/api/agenda/<token>.ics`).

De migratie van ronde 07 testen in een losse testdatabase (Docker nodig, raakt de echte database niet):
```
sh tests/db/r07-draaien.sh
```
