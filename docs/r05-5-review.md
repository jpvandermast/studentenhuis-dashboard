# Review ronde 05: meldingenlijst, agenda-koppeling en meldingen testen

## Controle 1 — 10 december 2026
**Oordeel:** goedgekeurd (geen eigen fixes nodig)
**Branch:** r05-meldingenlijst-agenda-koppeling · gecontroleerd tot commit 78554a1 · gemerged in 08b2abf

### In het kort (voor Josse)
Alles wat Antigravity bouwde, werkt: het belletje met de meldingenlijst, de aan/uit-schakelaars voor je agenda-link en de kortere bewaartijd van pushmeldingen. De migratie staat op de database, ronde 05 staat live, en je hebt één testmelding gekregen. Eén belangrijk punt buiten de code: de planning van de huistaakmeldingen draait wel, maar GitHub start die runs tot 12 uur te laat. De maandagmelding kwam op 7 december om 21:32 binnen in plaats van 09:00. Dat mocht ik volgens de eisen niet zelf aanpassen; je kiest het in de handmatige stappen.

### Eisen
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| G1 | ok | `public/js/r05-ui.js`, `public/js/app.js` (belletje, `openPhoneMeldingen`), `sd_get_mijn_meldingen` in `supabase/migration_r05.sql`; nageklikt op mock-server 390×844 | Badge "3", lijst met huistaak, samen eten, verjaardag, activiteit, datumprikker; tik op huistaak opent Taken → Mijn taak en badge wordt 2. De lijst leest uit de logtabellen, waarin ook meldingen staan die niet afgeleverd konden worden (`no_subscription`), dus een gemiste melding staat er bij het volgende openen. Wordt opnieuw geladen bij openen, terugkeren naar de app en weer online komen. |
| G2 | ok | `public/js/settings.js` (`buildAgendaSyncHtml`); mock 390×844 | Groepen Huis (3 schakelaars) en Persoonlijk (Mijn huistaak), uitleg over verversvertraging eronder. |
| G3 | ok | `api/agenda/[token].js` + `tests/r05-agenda-ics.test.js`; mock: na uitzetten "Mijn huistaak" en aanzetten "Verjaardagen" 0× `CATEGORIES:Huistaak`, 12× `CATEGORIES:Verjaardag`; productie: Josse' bestaande link geeft na de update nog steeds alleen Huistaak (24) + Huisactiviteit (5) | Alle 9 bestaande tokens kregen de standaard (huisactiviteiten + huistaak aan). |
| H1 | ok | `tests/r05-meldingen-h1-h4.test.js` (dry_run, gesimuleerde datums) | Maandag 09:00 iedereen met taak, dinsdag 12:00 alleen open, vrijdag alleen vuilnis, tweede run geen dubbele. Dinsdagtijd niet aangepast. |
| H2 | deels | `gh workflow list`, `gh secret list`, `gh run list`, `sd_melding_logs` | Workflow actief, `CRON_SECRET` staat als secret, laatste 12 runs geslaagd. **Maar** GitHub start geplande runs tot ±12 uur te laat en slaat er een deel over: maandag 7 dec meldingen om 21:32, dinsdag 8 dec herinnering om 21:14, vrijdag 4 dec vuilnis om 17:51. Zie probleem 1. |
| H3 | ok | `POST /api/notifications/test` met alleen Josse' id → `{"ok":true,"sent":1}` | Kwam vanaf de nieuwe code (TTL 5 min). Ontvangst op je telefoon kan ik niet zien: zie handmatig. |
| H4 | ok | `public/js/r05-logica.js` (`PUSH_TTL_BY_SOORT`), `api/_push-helper.js`, `api/_notify-channel.js` | TTL 12–72 uur per soort, uitleg in rapport is eerlijk (geen garanties over iPhone). |
| Z1 | ok | `npm test` 85/85 (vóór en na merge) | Geen bestaande tests aangepast. |
| Z2 | ok | migratie nagelezen + uitgevoerd; `has_function_privilege` | Alleen `sd_`, additief, `IF NOT EXISTS`/`CREATE OR REPLACE`, geen drop. 5 functies `SECURITY DEFINER` + `search_path`; `anon` mag ze niet uitvoeren, `authenticated` wel (functies controleren zelf wie je bent). |
| Z3 | ok | 14 screenshots in `docs/screenshots/r05/`; zelf nageklikt 390×844 (donker), inactief en iPad | Geen horizontale scroll, 0 console-errors. |
| Z4 | ok | tests gebruiken `dry_run` en gemockte fetch | Enige echte melding: de H3-testmelding aan Josse. |
| Z5 | ok | `README.md`, `AGENTS.md` | README na merge door mij bijgewerkt naar "live". |

### Gevonden problemen
| # | Ernst | Wat | Waar | Afhandeling |
|---|---|---|---|---|
| 1 | hoog | GitHub-planning loopt tot 12 uur achter; huistaakmeldingen komen 's avonds in plaats van 's ochtends/'s middags | `.github/workflows/huistaken-meldingen.yml` (GitHub-gedrag, niet de code) | Josse kiest (mocht niet zelf aanpassen). Voorstel: Vercel Cron erbij voor dezelfde tijden; dubbele runs zijn veilig door de `dedup_key`. |
| 2 | laag | In de meldingenlijst blijft onderin "Vandaag" (of het vorige tabblad) oplichten | `public/js/app.js` `openPhoneMeldingen` | Laten staan (cosmetisch, net als bij Boodschappen). |
| 3 | laag (bestond al) | `/api/notifications/test` heeft geen inlogcontrole: wie een huisgenoot-id kent, kan die een testmelding sturen | `api/notifications/test.js` | Suggestie voor een volgende ronde. |

### Controles
- Build: geen build-stap · Lint/typecheck: niet aanwezig · Tests: 85/85 · npm audit: 0 kwetsbaarheden
- Geheimen: niets in de diff; alleen `.env.example` in git · Supabase: prefix, RLS en rechten in orde; security-advisors melden voor de nieuwe functies alleen de bewuste "ingelogde gebruiker mag aanroepen" · Console-errors: 0
- Scope: alleen r05-onderdelen. Klein extra: inactieve huisgenoten worden nu ook in `cron.js`/`event.js` overgeslagen (past bij "Bijzondere situaties"). `sd_get_or_create_agenda_token` weigert nu inactieve huisgenoten.
- Aangepaste tests: geen; 5 nieuwe testbestanden.
- Niet van de bouwer: map `docs/_vervallen/` stond ongecommit in de werkmap (oude r03-bestanden). Niet aangeraakt.

### Klopte het rapport?
Ja, het rapport klopt met de code. Het enige wat het rapport niet kon zien: dat de GitHub-planning in de praktijk uren te laat loopt.

### Live zetten
Migratie `migration_r05.sql` uitgevoerd vóór de merge. Gemerged in `08b2abf` (`--no-ff`), Vercel-productiedeploy geslaagd, rooktest op https://studentenhuis-dashboard.vercel.app (pagina, nieuwe scripts, service worker v9, agenda-link) in orde.
