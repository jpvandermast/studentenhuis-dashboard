'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_r03.sql'), 'utf8');

test('Z2: migration_r03.sql gebruikt alleen sd_-objecten, is additief en idempotent', () => {
  assert.equal(/\bDROP\s+TABLE\b/i.test(sql), false);
  assert.equal(/\bTRUNCATE\b/i.test(sql), false);
  assert.equal(/\bauth\.config\b/i.test(sql), false);

  const createdTables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS public\.(\w+)/gi)].map((m) => m[1]);
  for (const tbl of createdTables) {
    assert.ok(tbl.startsWith('sd_'), `Tabel ${tbl} mist sd_-prefix`);
    assert.ok(
      new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`, 'i').test(sql),
      `RLS niet aangezet op ${tbl}`
    );
  }

  const createdFuncs = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)/gi)].map((m) => m[1]);
  assert.ok(createdFuncs.includes('sd_r03_swap_anytimers_once'));
  for (const fn of createdFuncs) {
    assert.ok(fn.startsWith('sd_'), `Functie ${fn} mist sd_-prefix`);
  }
});

test('A4/A5: migration_r03.sql bevat zelf-beschermde eenmalige omwisseling voor admin-anytimers', () => {
  assert.match(sql, /r03_anytimers_richting_omgewisseld/);
  assert.match(sql, /ON CONFLICT \(sleutel\) DO NOTHING/i);
  assert.match(sql, /WHERE bron = 'admin'/i);
  assert.match(sql, /SECURITY DEFINER/i);
  assert.match(sql, /SET search_path = public/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.sd_r03_swap_anytimers_once\(\) FROM PUBLIC/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.sd_r03_swap_anytimers_once\(\) TO service_role/i);
  assert.match(sql, /SELECT public\.sd_r03_swap_anytimers_once\(\);/i);
});
