# studentenhuis-dashboard (Huize Simba)

Dashboard en huisapp voor studentenhuis Huize Simba: turven, huistaken, agenda en meldingen, met een mobiele weergave, een huis-iPad-weergave en een MacBook-beheerweergave.

- **Status (10 december 2026):** ronde 03 — Fase 1 (nieuwe navigatie met Vandaag-startscherm, Taken met 3 segmenten, Meer, iPad 48 px + tandwiel, MacBook 4 groepen; anytimer-bord omgedraaid met volledige namen en eenmalige omwisseling) is gebouwd op branch `r03-navigatie-en-functies` (plan: [`docs/r03-3-plan.md`](docs/r03-3-plan.md), rapport: [`docs/r03-4-rapport.md`](docs/r03-4-rapport.md)) en wacht op controle door Claude Code. Fase 2 (verjaardagen, samen eten, woonkamer reserveren, boodschappen) en Fase 3 (meldingenlijst, agenda-filters, meldingtest) staan uitgewerkt in `docs/r03-3-plan.md` voor `r04`/`r05`.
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
| r03 | Fase 1: nieuwe indeling (Vandaag, Turven, Taken, Agenda, Meer; iPad 48 px + tandwiel; MacBook 4 groepen) en anytimer-bord omgedraaid + eenmalige migratie | Fase 1 gebouwd op branch `r03-navigatie-en-functies` (`docs/r03-4-rapport.md`); Fase 2 & 3 in `docs/r03-3-plan.md` voor `r04`/`r05` |

Rondebestanden staan in [`docs/`](docs/).

## Testen
```
npm install
npm test
```
