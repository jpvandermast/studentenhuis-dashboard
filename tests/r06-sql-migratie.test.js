'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sqlR06 = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_r06.sql'), 'utf8');
const sqlNaLive = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_r06_na_live.sql'), 'utf8');

test('I2: migration_r06.sql verandert geen bestaande functies en is additief/idempotent met sd_-prefix', () => {
  // Geen enkele bestaande functie mag in migration_r06.sql overschreven worden
  const fnNames = [...sqlR06.matchAll(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.([a-zA-Z0-9_]+)/gi)].map((m) => m[1]);
  assert.ok(fnNames.length >= 6);
  for (const name of fnNames) {
    assert.ok(name.startsWith('sd_r06_'), `Bestaande functie gewijzigd in migration_r06.sql: ${name}`);
  }
  assert.doesNotMatch(sqlR06, /\bDROP\s+TABLE\b/i);
  assert.match(sqlR06, /CREATE TABLE IF NOT EXISTS public\.sd_ruil_aanpassingen/i);
  assert.match(sqlR06, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(sqlR06, /SECURITY DEFINER/i);
  assert.match(sqlR06, /SET search_path = public/i);
  assert.match(sqlR06, /REVOKE ALL ON FUNCTION public\.sd_r06_bak_delete_tijd\(uuid\) FROM PUBLIC, anon/i);
  assert.match(sqlR06, /REVOKE ALL ON FUNCTION public\.sd_r06_request_ruil_aanpassing\(text, uuid, text, jsonb\) FROM PUBLIC, anon/i);
  assert.match(sqlR06, /REVOKE ALL ON FUNCTION public\.sd_r06_admin_undo_ruil\(text, uuid\) FROM PUBLIC, anon/i);
});

test('C4/D7: migration_r06_na_live.sql zet sd_bak_delete_tijd en sd_undo_ruil dicht', () => {
  assert.match(sqlNaLive, /CREATE OR REPLACE FUNCTION public\.sd_bak_delete_tijd/i);
  assert.match(sqlNaLive, /v_row\.huisgenoot_id IS DISTINCT FROM v_mijn_id/i);
  assert.match(sqlNaLive, /REVOKE ALL ON FUNCTION public\.sd_bak_delete_tijd\(uuid\) FROM PUBLIC, anon/i);

  assert.match(sqlNaLive, /CREATE OR REPLACE FUNCTION public\.sd_undo_ruil/i);
  assert.match(sqlNaLive, /IF NOT public\.sd_is_admin\(\) THEN/i);
  assert.match(sqlNaLive, /REVOKE ALL ON FUNCTION public\.sd_undo_ruil\(uuid\) FROM PUBLIC, anon/i);
});
