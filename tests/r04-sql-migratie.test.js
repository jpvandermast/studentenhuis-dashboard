'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_r04.sql'), 'utf8');

test('Z2: migration_r04.sql gebruikt alleen sd_-objecten, is additief en idempotent', () => {
  assert.equal(/\bDROP\s+TABLE\b/i.test(sql), false);
  assert.equal(/\bTRUNCATE\b/i.test(sql), false);
  assert.equal(/\bauth\.config\b/i.test(sql), false);

  const createdTables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS public\.(\w+)/gi)].map((m) => m[1]);
  assert.deepEqual(createdTables, [
    'sd_eetpolls',
    'sd_eetpoll_antwoorden',
    'sd_woonkamer_reserveringen',
    'sd_boodschappen'
  ]);

  for (const tbl of createdTables) {
    assert.ok(tbl.startsWith('sd_'), `Tabel ${tbl} mist sd_-prefix`);
    assert.ok(
      new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`, 'i').test(sql),
      `RLS niet aangezet op ${tbl}`
    );
  }

  const alteredTables = [...sql.matchAll(/ALTER TABLE public\.(\w+)/gi)].map((m) => m[1]);
  for (const tbl of alteredTables) {
    assert.ok(tbl.startsWith('sd_'), `Gewijzigde tabel ${tbl} mist sd_-prefix`);
  }
});

test('Z2: elke nieuwe functie heeft SECURITY DEFINER, search_path en expliciete REVOKE voor anon/authenticated', () => {
  const createdFuncs = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\s*\(/gi)].map((m) => m[1]);
  const expectedFuncs = [
    'sd_is_valid_verjaardag',
    'sd_get_r04_state',
    'sd_set_mijn_verjaardag',
    'sd_admin_set_verjaardag',
    'sd_save_eetpoll',
    'sd_ipad_create_eetpoll',
    'sd_respond_eetpoll',
    'sd_delete_eetpoll',
    'sd_save_woonkamer_reservering',
    'sd_ipad_create_woonkamer_reservering',
    'sd_delete_woonkamer_reservering',
    'sd_add_boodschap',
    'sd_ipad_add_boodschap',
    'sd_update_boodschap',
    'sd_toggle_boodschap_gekocht',
    'sd_delete_boodschap'
  ];

  assert.deepEqual(createdFuncs, expectedFuncs);

  for (const fn of createdFuncs) {
    assert.ok(fn.startsWith('sd_'), `Functie ${fn} mist sd_-prefix`);
    assert.ok(
      new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC`, 'i').test(sql),
      `REVOKE FROM PUBLIC ontbreekt voor ${fn}`
    );
    assert.ok(
      new RegExp(`REVOKE EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) FROM anon, authenticated`, 'i').test(sql),
      `REVOKE FROM anon, authenticated ontbreekt voor ${fn}`
    );
  }

  // Niet-iPad mutaties en admin-functies mogen NIET aan anon worden toegekend
  const noAnonFuncs = [
    'sd_is_valid_verjaardag',
    'sd_set_mijn_verjaardag',
    'sd_admin_set_verjaardag',
    'sd_save_eetpoll',
    'sd_respond_eetpoll',
    'sd_delete_eetpoll',
    'sd_save_woonkamer_reservering',
    'sd_delete_woonkamer_reservering',
    'sd_add_boodschap',
    'sd_update_boodschap',
    'sd_toggle_boodschap_gekocht',
    'sd_delete_boodschap'
  ];

  for (const fn of noAnonFuncs) {
    assert.equal(
      new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO [^;]*\\banon\\b`, 'i').test(sql),
      false,
      `${fn} mag geen EXECUTE voor anon krijgen`
    );
  }

  // Elke SECURITY DEFINER functie heeft SET search_path = public
  const definerCount = (sql.match(/^\s*SECURITY DEFINER\s*$/gmi) || []).length;
  const searchPathCount = (sql.match(/^\s*SET search_path = public\s*$/gmi) || []).length;
  assert.equal(definerCount, expectedFuncs.length);
  assert.equal(searchPathCount, expectedFuncs.length);
});

test('B16/C5/D6/E5/F3/H5: SQL handhaaft rolrechten, iPad-actiefcheck en meldingsoorten', () => {
  assert.match(sql, /Alleen de maker of de admin mag dit\./);
  assert.match(sql, /Huisgenoot niet gevonden of niet actief\./);
  assert.match(sql, /'verjaardag'/);
  assert.match(sql, /'eetpoll_nieuw'/);
  assert.match(sql, /interval '24 hours'/i);
  assert.match(sql, /sd_current_huisgenoot_id\(\)/);
  assert.match(sql, /sd_is_admin\(\)/);
});
