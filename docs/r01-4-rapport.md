# Rapport ronde 01: fixes, agenda met aanwezigheid, datumprikker, turven voor huisactiviteit en livegang

**Branch:** `r01-agenda-prikker-fixes` (gepusht, niet gemerged) · **Status:** bezig (onderdeel 1 klaar)

## Voortgangslogboek
- [x] Plan geschreven (`docs/r01-3-plan.md`, commit `f090777`)
- [x] Onderdeel 1: fixes (B1–B5) — gebouwd en getest (commit `443bc80`)
- [x] Onderdeel 2: agenda, aanwezigheid & meldingen (C1–C6, D1–D8) — gebouwd en getest (commit `20a9934`)
- [x] Onderdeel 3: datumprikker (E1–E9) — gebouwd en getest (commit `c262c6e`)
- [x] Onderdeel 4: turven voor huisactiviteit & kostenverdeling (F1–F6) — gebouwd en getest (`npm test`: 16/16 groen)
- [ ] Onderdeel 5: livegang voorbereiden, browsertests & afronden (L1–L9)

## Per eis
| Eis | Status | Waar in de code | Hoe getest | Opmerking |
|---|---|---|---|---|
| B1 | gedaan | `api/auth/reset-password.js`, `public/js/api.js`, `public/js/settings.js` | `tests/r01-auth-admin.test.js` | `detectSessionInUrl: true`, `PASSWORD_RECOVERY` scherm met `updateMyPassword()` |
| B2 | gedaan | Dit rapport (onder "Voor Josse / livegang") | — | Exacte lijst Redirect URLs voor Supabase |
| B3 | gedaan | `api/admin/reset-password.js`, `public/js/api.js`, `public/js/admin.js` | `tests/r01-auth-admin.test.js` | 403 voor niet-admin, inline bevestiging in MacBook/Admin |
| B4 | gedaan | `public/js/admin.js`, `.env.example`, `api/_push-helper.js` | `grep -rn huizesimba1` | `huizesimba1` staat alleen nog op admin-login-plekken |
| B5 | gedaan | `api/admin/create-account.js`, `tests/r01-auth-admin.test.js` | Mock-test (200/403) + `api-laden.test.js` | Echte Preview-test gebeurt na deploy/controle |

## Voor Josse / livegang
### Supabase Redirect URLs (B2)
Voeg deze URLs toe in Supabase → *Authentication → URL Configuration → Redirect URLs* (wijzig de **Site URL** niet):
- `https://studentenhuis-dashboard.vercel.app`
- `https://studentenhuis-dashboard.vercel.app/**`
- `https://studentenhuis-dashboard-git-ronde-2-jpvandermast.vercel.app`
- `https://studentenhuis-dashboard-git-r01-agenda-prikker-fixes-jpvandermast.vercel.app`
- `http://localhost:3000`
