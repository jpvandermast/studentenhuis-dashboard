# studentenhuis-dashboard (Huize Simba)

Dashboard en huisapp voor studentenhuis Huize Simba: turven, huistaken, agenda en meldingen, met een mobiele weergave, een huis-iPad-weergave en een MacBook-beheerweergave.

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

Rondebestanden staan in [`docs/`](docs/).

## Testen
```
npm install
npm test
```
