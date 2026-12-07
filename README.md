# studentenhuis-dashboard (Huize Simba)

Dashboard en huisapp voor studentenhuis Huize Simba: turven, huistaken, agenda en meldingen, met een mobiele weergave, een huis-iPad-weergave en een MacBook-beheerweergave.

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
| r02 | Schermranden iPhone, biertje-icoon, productwissel-bug, voorraad aan/uit, agenda voor iedereen, e-mailveld, fiscus Lars, Anytimers, Bak-tijden (telefoon, iPad, admin) | gebouwd op branch `r02-uitbreiding` (`docs/r02-4-rapport.md`); wacht op controle Claude Code |

Rondebestanden staan in [`docs/`](docs/).

## Testen
```
npm install
npm test
```
