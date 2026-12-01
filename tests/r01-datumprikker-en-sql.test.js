'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const r01Logic = require('../public/js/activiteit-kosten');

test('E5: beste datumoptie kiest meeste Ja en bij gelijkstand meeste Misschien', () => {
  const opties = [
    { id: 'o1', datum: '2026-12-18' },
    { id: 'o2', datum: '2026-12-19' },
    { id: 'o3', datum: '2026-12-20' }
  ];
  const antwoorden = [
    { optie_id: 'o1', huisgenoot_id: 'h1', status: 'ja' },
    { optie_id: 'o1', huisgenoot_id: 'h2', status: 'ja' },
    { optie_id: 'o1', huisgenoot_id: 'h3', status: 'nee' },

    { optie_id: 'o2', huisgenoot_id: 'h1', status: 'ja' },
    { optie_id: 'o2', huisgenoot_id: 'h2', status: 'ja' },
    { optie_id: 'o2', huisgenoot_id: 'h3', status: 'misschien' },

    { optie_id: 'o3', huisgenoot_id: 'h1', status: 'misschien' },
    { optie_id: 'o3', huisgenoot_id: 'h2', status: 'misschien' }
  ];

  const best = r01Logic.pickBestPrikkerOption(opties, antwoorden);
  assert.ok(best);
  assert.equal(best.optie.id, 'o2');
  assert.equal(best.ja, 2);
  assert.equal(best.misschien, 1);

  assert.equal(r01Logic.pickBestPrikkerOption(opties, []), null);
});

test('SQL migratie r01: alleen sd_-prefix, idempotent en RLS aan op alle nieuwe tabellen', () => {
  const sqlPath = path.join(__dirname, '..', 'supabase', 'migration_r01.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  const newTables = [
    'sd_activiteit_genodigden',
    'sd_activiteit_aanwezigheid',
    'sd_datumprikkers',
    'sd_datumprikker_genodigden',
    'sd_datumprikker_opties',
    'sd_datumprikker_antwoorden',
    'sd_agenda_melding_logs'
  ];

  for (const tbl of newTables) {
    assert.ok(sql.includes(`CREATE TABLE IF NOT EXISTS public.${tbl}`), `Tabel ${tbl} moet idempotent worden aangemaakt`);
    assert.ok(sql.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`), `RLS moet aan staan op ${tbl}`);
  }

  // Controleer dat er geen DROP TABLE of auth-instellingen gewijzigd worden
  assert.ok(!/\bDROP\s+TABLE\b/i.test(sql), 'Migratie mag geen DROP TABLE bevatten');
  assert.ok(!/\bauth\.config\b/i.test(sql), 'Migratie mag geen auth-instellingen aanraken');

  // Controleer dat belangrijke RPCs bestaan en rechten afdwingen
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.sd_prikker_to_activiteit'), 'E9 RPC ontbreekt');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.sd_set_activiteit_aanwezigheid'), 'C6/D1 RPC ontbreekt');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.sd_admin_delete_activiteit'), 'Delete-check met turfs ontbreekt');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.sd_add_activiteit_turf'), 'F1/F2 RPC ontbreekt');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.sd_close_month'), 'F4/F5 maandafsluiting ontbreekt');
});
