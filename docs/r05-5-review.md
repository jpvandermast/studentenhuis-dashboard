# Review ronde 05: meldingenlijst, agenda-koppeling en meldingen testen

## Controle 1 — 10 december 2026
**Oordeel:** goedgekeurd (geen eigen fixes nodig)
**Branch:** r05-meldingenlijst-agenda-koppeling · gecontroleerd tot commit 78554a1 · gemerged in 08b2abf

### In het kort (voor Josse)
Alles wat Antigravity bouwde, werkt: het belletje met de meldingenlijst, de aan/uit-schakelaars voor je agenda-link en de kortere bewaartijd van pushmeldingen. De migratie staat op de database, ronde 05 staat live, en je hebt één testmelding gekregen. Eén belangrijk punt buiten de code: in Beheer staan de huistaakmeldingen op 17:00 (maandag, dinsdag en vrijdag), maar de GitHub-planning draait om 09:00 en 12:00. Op die tijden stuurt de app nog niets, omdat het nog geen 17:00 is. Dat er toch meldingen komen, is alleen omdat GitHub de runs uren te laat start; de maandagmelding van 7 december kwam daardoor pas om 21:32. Dat mocht ik volgens de eisen niet zelf aanpassen; je kiest het in de handmatige stappen.

### Eisen
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| G1 | ok | `public/js/r05-ui.js`, `public/js/app.js` (belletje, `openPhoneMeldingen`), `sd_get_mijn_meldingen` in `supabase/migration_r05.sql`; nageklikt op mock-server 390×844 | Badge "3", lijst met huistaak, samen eten, verjaardag, activiteit, datumprikker; tik op huistaak opent Taken → Mijn taak en badge wordt 2. De lijst leest uit de logtabellen, waarin ook meldingen staan die niet afgeleverd konden worden (`no_subscription`), dus een gemiste melding staat er bij het volgende openen. Wordt opnieuw geladen bij openen, terugkeren naar de app en weer online komen. |
| G2 | ok | `public/js/settings.js` (`buildAgendaSyncHtml`); mock 390×844 | Groepen Huis (3 schakelaars) en Persoonlijk (Mijn huistaak), uitleg over verversvertraging eronder. |
| G3 | ok | `api/agenda/[token].js` + `tests/r05-agenda-ics.test.js`; mock: na uitzetten "Mijn huistaak" en aanzetten "Verjaardagen" 0× `CATEGORIES:Huistaak`, 12× `CATEGORIES:Verjaardag`; productie: Josse' bestaande link geeft na de update nog steeds alleen Huistaak (24) + Huisactiviteit (5) | Alle 9 bestaande tokens kregen de standaard (huisactiviteiten + huistaak aan). |
| H1 | ok | `tests/r05-meldingen-h1-h4.test.js` (dry_run, gesimuleerde datums) | Getest met de standaardtijden uit de code (09:00/12:00); live staat in Beheer 17:00 ingesteld, en de logica is dezelfde. Maandag iedereen met taak, dinsdag alleen open, vrijdag alleen vuilnis, tweede run geen dubbele. Dinsdagtijd niet aangepast. |
| H2 | deels | `gh workflow list`, `gh secret list`, `gh run list`, `sd_melding_logs` | Workflow actief, `CRON_SECRET` staat als secret, laatste 12 runs geslaagd. **Maar** de tijden passen niet: `sd_rooster_config` heeft `maandag_uur`, `dinsdag_uur` en `vrijdag_uur` = 17:00, terwijl de workflow om 09:00/12:00 (NL) draait, wanneer `cron.js` nog niets stuurt. Daarnaast start GitHub runs uren te laat of slaat ze over. Gevolg: maandag 7 dec meldingen om 21:32, dinsdag 8 dec herinnering om 21:14, vrijdag 4 dec vuilnis om 17:51. Zie probleem 1. |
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
| 1 | hoog | Planning (09:00/12:00) past niet bij de ingestelde tijd 17:00, en GitHub loopt uren achter; huistaakmeldingen komen 's avonds laat | `.github/workflows/huistaken-meldingen.yml` (GitHub-gedrag, niet de code) | Josse kiest (mocht niet zelf aanpassen). Voorstel: Vercel Cron erbij om 17:00 (ma/di/vr) en 10:00 (dagelijks); dubbele runs zijn veilig door de `dedup_key`. |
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

## Aanpassing na controle — 10 december 2026 (op verzoek van Josse)
- **Vercel Cron toegevoegd** in `vercel.json`: `0 9 * * *` (10:00 in de winter, 11:00 in de zomer) en `0 16 * * *` (17:00 in de winter, 18:00 in de zomer). Beide roepen `/api/notifications/cron` aan. Vercel stuurt daarbij `CRON_SECRET` mee; die staat in Vercel.
- **GitHub-planning gelijkgezet** als reserve: dagelijks 10:00 en 17:00 (NL). De oude runs om 09:00 en 12:00 stuurden niets, omdat in Beheer 17:00 staat.
- **Huisactiviteit-herinnering (7 dagen, eis D5 uit r01) vervallen** op verzoek van Josse. Weggehaald uit `api/notifications/cron.js`.
- **"Datumprikker sluit morgen" van 10:00 naar 17:00** (`PRIKKER_UUR` in `cron.js`). Verjaardagen blijven om 10:00.
- **Maandafsluiting uit `vercel.json` gehaald.** Vercel Cron staat voor het hele project uit (sinds r01). Zonder deze stap zou de maandafsluiting meegaan zodra Josse de crons aanzet. `docs/r01-7-handmatig.md` stap 6 is bijgewerkt.
- Tests: nieuw `tests/r05-meldingstijden.test.js`. Die test faalt op de oude code en slaagt op de nieuwe; totaal 87/87.
- Nog door Josse: Vercel Cron aanzetten in het dashboard (`r05-7-handmatig.md` stap 2). De Vercel-CLI-sessie op deze Mac is verlopen, en de Vercel-koppeling kan deze instelling niet aanpassen.
