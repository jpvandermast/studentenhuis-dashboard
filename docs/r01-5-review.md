# Review ronde 01: fixes, agenda met aanwezigheid, datumprikker, turven voor huisactiviteit en livegang

## Controle 1 — 1 december 2026
**Oordeel:** goedgekeurd na eigen fixes
**Branch:** `r01-agenda-prikker-fixes` · gecontroleerd tot commit `503885d` (incl. eigen fixes)

### In het kort (voor Josse)
Antigravity heeft alle onderdelen echt gebouwd, en de belangrijkste rekenregels kloppen: ik heb de database-functies in een lokale testdatabase nagespeeld (niet-admin wordt geweigerd, aanwezigheid alleen voor jezelf, 05:00-grens, kosten tot op de cent verdeeld). Ik vond één echt veiligheidslek: via de meldingen-route kon iedereen op internet eigen tekst laten mailen vanaf het huis-Gmailadres. Dat heb ik zelf gerepareerd. Verder bleek de Vercel Cron (maandafsluiting) aan te staan, terwijl hij uit hoorde te staan; hij zou vannacht om 02:00 draaien. Op jouw akkoord heb ik hem uitgezet. De migratie staat in de database. De schermen achter het inloggen heb ik niet live kunnen aanklikken (daar is jouw wachtwoord voor nodig); die zijn op code en met de screenshots van Antigravity gecontroleerd.

### Eisen
| Eis | Oordeel | Bewijs | Opmerking |
|---|---|---|---|
| A1 | ok | `tests/api-laden.test.js` groen; alle routes op Preview geven 4xx i.p.v. 500 | |
| A2 | ok | Preview-URL opent zonder Vercel-login (geen SSO/wachtwoord op het project) | |
| A3 | ok | `AGENTS.md`, `CLAUDE.md`, `README.md` in `app/` | |
| B1 | ok (code) | `api/auth/reset-password.js`, `public/js/settings.js:59` (PASSWORD_RECOVERY), link op inlogscherm gezien op Preview 390×844 | Geen echte herstelmail verstuurd. Werkt alleen voor huisgenoten met een e-mailadres (nu 1 van 11). Redirect URLs nog toevoegen (handmatig) |
| B2 | ok | Site URL niet aangeraakt; lijst Redirect URLs in `r01-7-handmatig.md` | |
| B3 | ok | `api/admin/reset-password.js`; niet-admin → 403 (live op Preview); bevestigingsstap in `admin.js:649` | |
| B4 | ok | `grep huizesimba1` → alleen admin-login, AGENTS, tests en oude ronde-2-migratie | Verouderde regel in `../README.md` zelf bijgewerkt |
| B5 | kan niet testen | code + mocktest; `create-account` zonder admin → 403 op Preview | Echt account aanmaken = handmatig (L4) |
| C1 | ok | `sd_get_huistaken_state` zonder bovengrens; `agenda.js:282` | |
| C2 | ok | `sd_admin_save_activiteit` + lokale SQL-test (3 genodigden) | |
| C3 | ok | lokale SQL-test: niet-admin krijgt "Alleen de admin mag…" | |
| C4 | ok | `datum_gewijzigd_op` + melding `activiteit_datum_gewijzigd` | |
| C5 | ok | antwoorden verwijderd bij datumwijziging (`migration_r01.sql:573`) | |
| C6 | ok | `agenda.js` + `sd_set_activiteit_aanwezigheid` (weigert na start) | |
| D1–D3 | ok (code) | `huistaken.js` kaart bovenaan, geen modal; alleen `mobiel` + ingelogd; unittest | Niet live aangeklikt (login nodig) |
| D4 | ok | `event.js` (na eigen fix: inhoud uit database) | |
| D5 | ok | `cron.js` stap 4a, 7 dagen, dedup | |
| D6–D7 | ok | `_notify-channel.js`: push → mail → alleen pop-up; dedup-log; inactief overgeslagen | |
| D8 | ok | workflow `0 8,9 * * *` + check ≥ 10:00 Amsterdam | |
| E1–E9 | ok | lokale SQL-test: alleen genodigden antwoorden, alleen maker sluit, alleen maker/admin zet in agenda, admin kan activiteit daarna wijzigen | Zie probleem 4 (klein) |
| F1–F3 | ok | `sd_add_activiteit_turf` (lokale test: voorraad 24→17, undo terug naar 24; activiteit over 3 dagen geweigerd); `app.js` localStorage-suggestie | |
| F4 | ok | lokale maandafsluiting: 1× "ja" → alles bij die persoon; niemand "ja" → 11 genodigden, 260 ct = 7×24 + 4×23; som regels = totaal (676 = 676) | |
| F5 | ok | WBW-tekst toont per persoon "Huisavond (7 biertjes gedeeld, jouw deel € 3,64)"; jaaroverzicht regel "Huisactiviteiten" | Datum van de activiteit staat niet in de tekst, alleen de titel |
| F6 | ok | 12 bestaande tests ongewijzigd en groen; 4 nieuwe testbestanden | |
| L1 | zie "Live zetten" | | |
| L2 | ok | Testdata: alleen 2 turfs (26 en 27 nov) die al ongedaan zijn gemaakt; tellen nergens mee. Geen testactiviteiten, -prikkers, ruilverzoeken of mail-logs | Niets weggehaald; mag blijven staan |
| L3 | na merge | | |
| L4–L9 | handmatig | `r01-7-handmatig.md` | L8: cron staat nu uit (door mij, met jouw akkoord) |

### Gevonden problemen
| # | Ernst | Wat | Waar | Afhandeling |
|---|---|---|---|---|
| 1 | hoog | De openbare route `/api/notifications/event` nam titel, datum en ontvangers over uit de aanvraag. Iedereen kon zo via het huis-Gmail eigen tekst naar huisgenoten mailen. | `api/notifications/event.js` | Zelf opgelost (`867d2b7`): alles komt nu uit de database, alleen echte genodigden, onbekende id → 404. Nieuwe test `tests/r01-event-beveiliging.test.js` |
| 2 | hoog | Vercel Cron stond **aan** (eis zegt: uit tot livegang). Zou 1 dec 02:00 november afsluiten en mailen. | Vercel-project | Op Josse' akkoord uitgezet via de Vercel-API (`disabledAt` gezet) |
| 3 | laag | Ruwe datum (`2026-12-01`) in het venster "Turven voor huisactiviteit" | `public/js/app.js:599` | Zelf opgelost (`503885d`) |
| 4 | laag | Een prikker die door de admin zelf is gemaakt, heeft geen maker en kan dus door niemand gesloten worden | `sd_close_datumprikker` / `sd_update_datumprikker` | Niet bereikbaar in de app (alleen huisgenoten op mobiel zien "Nieuwe datumprikker"); laten staan |
| 5 | laag | Turft iemand meer biertjes voor een activiteit dan er op voorraad zijn, dan zet "ongedaan maken" er meer terug dan er afging | `sd_add_activiteit_turf` / `sd_undo_last_turf` | Randgeval; laten staan, voorraad kan de admin corrigeren |
| 6 | laag | Nieuwe r01-functies zijn voor `anon` aanroepbaar (Supabase geeft standaard rechten); ze controleren zelf de gebruiker en weigeren dan | migratie, grants | Geen actie nodig; zelfde patroon als bestaande functies |
| 7 | info | Oude regel in `../README.md` noemde huizesimba1 als mailaccount | `../README.md` | Zelf bijgewerkt |

### Controles
- Build: geen build-stap · Lint/typecheck: niet aanwezig in project · Tests: **17/17** groen (`npm test`) · npm audit (prod): 0 kwetsbaarheden
- Geheimen: niets gevonden in de diff of de git-geschiedenis van `main..branch`; `.env*` staat in `.gitignore`
- Supabase: alle objecten `sd_`; migratie lokaal én live twee keer gedraaid zonder fouten; RLS + policies op alle 7 nieuwe tabellen; Supabase-advisors: geen nieuwe meldingen voor `sd_`-tabellen. Vervangen functies (`sd_close_month`, `sd_get_jaaroverzicht`, `sd_get_dashboard_state`, `sd_undo_last_turf`, `sd_get_huistaken_state`) vergeleken met de live versie: alleen toevoegingen
- Console-errors: 0 op het inlogscherm van de Preview (390×844)
- Scope: geen ongevraagde functies gevonden; suggesties staan netjes apart in het rapport
- Aangepaste tests: geen; alleen nieuwe tests erbij (4 van Antigravity, 1 van mij)

### Klopte het rapport?
Grotendeels wel. Te positief op twee punten: de meldingen-route was niet veilig (het rapport noemt "geen e-mail gelekt", maar het omgekeerde lek, eigen tekst laten versturen, bestond wel), en het rapport schreef dat de cron "niet zelf aangezet" was, zonder te controleren dat hij al aan stond. Screenshot 04 toont nog de oude tabbalk; de CSS-fix daarvoor staat wel in de code.

### "Kon ik niet" van Antigravity
| Taak | Wat ik deed |
|---|---|
| Migratie uitvoeren | Eerst lokaal getest (Docker-Postgres met de eerdere migraties, identiek aan live), daarna live 2× uitgevoerd via de Supabase-CLI |
| B5 live testen op Preview | Route werkt (403 zonder admin). Een echt account aanmaken vraagt het admin-wachtwoord → handmatig (L4) |
| Mergen (L1) | Cron gecontroleerd (stond aan → met akkoord uitgezet), daarna gemerged; zie hieronder |

### Live zetten
Volgorde volgens de eisen: eerst `ronde-2` → `main`, dan `r01-agenda-prikker-fixes` → `main`. Resultaat staat in de status van `README.md`.

**Resultaat:** `ronde-2` gemerged in `80e409c`, ronde 01 in `72c024d` (beide `--no-ff`, geen geheimen in de geschiedenis, dus geen squash nodig). Productie-deploy `dpl_ir9eKYv2mCZ4SWZ8qDPhy2XBM1s6` is READY op https://studentenhuis-dashboard.vercel.app. Rooktest (L3): homepage 200; login, account aanmaken, wachtwoord terugzetten, meldingen, ICS en cron geven nette 4xx-antwoorden, geen 500; geen runtime-fouten in de Vercel-logs. Vercel Cron staat na de deploy nog steeds uit.
