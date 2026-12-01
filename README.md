# studentenhuis-dashboard (Huize Simba)

Dashboard en huisapp voor studentenhuis Huize Simba: turven, huistaken, agenda en meldingen, met een mobiele weergave, een huis-iPad-weergave en een MacBook-beheerweergave.

- **Status:** ronde 01 gebouwd op branch `r01-agenda-prikker-fixes`, wacht op controle Claude Code.
- **Live (`main`):** https://studentenhuis-dashboard.vercel.app
- **Preview `ronde-2`:** https://studentenhuis-dashboard-git-ronde-2-jpvandermast.vercel.app
- **GitHub:** https://github.com/jpvandermast/studentenhuis-dashboard
- **Supabase:** gedeeld project `tzqeokyogankvajfehul`, alleen `sd_`-objecten

Uitgebreide uitleg en de geschiedenis van eerdere rondes staan in [`../README.md`](../README.md) (bestanden `01`–`22` in de hoofdmap).
Regels voor AI's: [`AGENTS.md`](AGENTS.md).

## Rondes
| Ronde | Wat | Status |
|---|---|---|
| r00 | Crashfix inloggen (HTTP 500 door `web-push`), Preview zonder Vercel-login, repo-basis | klaar (Claude Code) |
| r01 | Fixes, agenda met aanwezigheid, datumprikker, turven voor huisactiviteit, livegang | gebouwd op `r01-agenda-prikker-fixes`, wacht op controle Claude Code |

Rondebestanden staan in [`docs/`](docs/).

## Testen
```
npm install
npm test
```
