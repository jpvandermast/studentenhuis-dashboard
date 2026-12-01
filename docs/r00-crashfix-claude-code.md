# Stap 0 voor Claude Code: crashfix inloggen (HTTP 500) en Preview zonder Vercel-login

*App: studentenhuis-dashboard · Datum: 1 december 2026 · Opgesteld met Josse in Claude chat*

Deze stap komt **vóór** ronde r01. Claude Code doet hem zelf; daarna bouwt Antigravity ronde r01 in één keer.
Achtergrond: `../fixes-ronde-2/21-briefing-voor-claude-chat.md` (hoofdstuk 1–3) en `../fixes-ronde-2/20-prompt-claude-code-login-fix.md`.
**Let op:** uit prompt 20 doe je **alleen probleem 1** (de crash). Probleem 2 (wachtwoord-resetflow) en de admin-wachtwoordreset zitten in r01 en worden door Antigravity gebouwd. Niet dubbel bouwen.

## Wat je doet
1. **Branch `ronde-2`** (niet `main`). Lees `../README.md`, `../17-rapport-ronde-2.md`, `docs/r01-1-eisen.md`.
2. **Crash oplossen (briefing 3.1):** `api/_push-helper.js` laadt `web-push` met `require()`, wat op Vercel (Node 26.x) faalt met `ERR_REQUIRE_ESM` → `Application exited with code 1`, waardoor o.a. `POST /api/auth/login` HTTP 500 geeft. Kies de kleinste robuuste ingreep (dynamische `import()` in een async functie, of een CommonJS-compatibele versie vastzetten). Controleer ook `nodemailer ^10` op hetzelfde probleem.
3. Controleer **alle** `api/**`-routes: `auth/login`, `admin/create-account`, `agenda/[token]`, `notifications/{cron,event,test}`, `monthly-close`, `push-config`.
4. **Test toevoegen** in `tests/`: elke `api/**/*.js` laat zich laden (require/import) zonder fout. Bestaande tests blijven groen.
5. Controleer of `main` hetzelfde probleem heeft (`git show main:api/_push-helper.js`, `git show main:package.json`). Meld het aan Josse; wijzig `main` niet los. (Het komt via de merge van deze ronde vanzelf mee.)
6. Commit + push `ronde-2`. Wacht tot de Preview-deployment `READY` is en controleer in de runtime-logs dat inloggen op naam werkt en er geen `Application exited with code 1` meer is.
7. **Vercel Deployment Protection voor Preview uitzetten** (briefing 3.5). Josse heeft op 1 december in Claude chat expliciet "ja" gezegd. Alleen de SSO/Vercel-Authentication-bescherming voor Preview-deployments; verder niets aan het project wijzigen. Controleer daarna dat de Preview-URL zonder Vercel-login opent. Lukt het niet via CLI/koppeling → `docs/r00-handmatig.md`.
8. **Repo-basis volgens de werkwijze** (er is nog geen `AGENTS.md`/`CLAUDE.md`/`README.md` in `app/`): maak `AGENTS.md` (regels voor alle AI's: Nederlands, alleen `sd_`-objecten in de gedeelde Supabase, migraties additief/idempotent, RLS aan, geen Auth-instellingen, geen geheimen in repo, branches `rNN-…`, nooit force-push, alleen Claude Code merget), `CLAUDE.md` (begint met `@AGENTS.md`) en een korte `README.md` die naar `../README.md` en `docs/` verwijst. Commit ook `docs/` mee.

## Regels
- Supabase gedeeld met de studiewebsite: alleen `sd_`, geen Auth-instellingen, geen SQL die al is uitgevoerd.
- Geen geheimen printen of committen. Productie niet los opnieuw bouwen in deze stap.
- Niet mergen naar `main` in deze stap. Mergen gebeurt na de controle van r01 (zie `docs/r01-1-eisen.md`, afspraken).

## Afsluiten
Korte samenvatting voor Josse in gewone taal (wat was kapot, welke routes waren geraakt, of `main` het ook had, Preview-login uit). Geef daarna de korte prompt voor Antigravity uit `docs/r01-2-opdracht-antigravity.md` (staat onderaan dat bestand).
