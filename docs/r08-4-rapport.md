# Rapport ronde 08: vuilnis twee keer, prijs met ingangsdatum en anytimers in huis

**Branch:** r08-vuilnis-prijs-anytimers (gepusht, niet gemerged) · **Laatste commit:** (wordt bijgewerkt) · **Status:** bezig

## Voortgangslogboek
- [x] Stap 1: `supabase/migration_r08.sql`, mock-server en DB-tests (`tests/db/r08-draaien.sh` + `r08-test.sql`) gebouwd en groen gedraaid in Docker Postgres 16 (commit `b59a4e6`).
- [x] Stap 2: Taken los & vuilnis twee keer in `rooster-engine.js`, `r06-logica.js`, `api.js`, `huistaken.js`, `vandaag.js`, `macbook.js` en `app.css` (commit `8aa6b71`).
- [x] Stap 3: Meldingen ma/di/vr/za (gegroepeerd per persoon, `zaterdag_vuilnis`, terugval bij ontbrekende tabel, stoppen bij andere fout) in `cron.js`, `r05-logica.js` en `r05-ui.js` (commit `b2f1609`).
- [x] Stap 4: Prijs met ingangsdatum, preview, kalender `maxIso` en 6s "Ongedaan maken" in `ds-ui.js`, `api.js` en `macbook.js`.
- [ ] Stap 5: Anytimers in huis, onderste balk iPhone en afronden.
