'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_r05.sql'), 'utf8');

test('Z2: migration_r05.sql gebruikt alleen sd_-objecten, is additief en idempotent', () => {
  assert.equal(/\bDROP\s+TABLE\b/i.test(sql), false);
  assert.equal(/\bTRUNCATE\b/i.test(sql), false);
  assert.equal(/\bauth\.config\b/i.test(sql), false);

  const alteredTables = [...sql.matchAll(/ALTER TABLE public\.(\w+)/gi)].map((m) => m[1]);
  assert.ok(alteredTables.length >= 3);
  for (const tbl of alteredTables) {
    assert.ok(tbl.startsWith('sd_'), `Gewijzigde tabel ${tbl} mist sd_-prefix`);
    assert.ok(
      new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`, 'i').test(sql),
      `RLS niet aangezet/herbevestigd op ${tbl}`
    );
  }
});

test('Z2: elke functie heeft SECURITY DEFINER, search_path, REVOKE en geen anon-EXECUTE', () => {
  const createdFuncs = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\s*\(/gi)].map((m) => m[1]);
  const expectedFuncs = [
    'sd_get_mijn_meldingen',
    'sd_mark_melding_gelezen',
    'sd_mark_alle_meldingen_gelezen',
    'sd_get_or_create_agenda_token',
    'sd_set_agenda_voorkeuren'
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
    assert.equal(
      new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO [^;]*\\banon\\b`, 'i').test(sql),
      false,
      `${fn} mag geen EXECUTE voor anon krijgen`
    );
    assert.ok(
      new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO authenticated, service_role`, 'i').test(sql),
      `GRANT aan authenticated, service_role ontbreekt voor ${fn}`
    );
  }

  const definerCount = (sql.match(/^\s*SECURITY DEFINER\s*$/gmi) || []).length;
  const searchPathCount = (sql.match(/^\s*SET search_path = public\s*$/gmi) || []).length;
  assert.equal(definerCount, expectedFuncs.length);
  assert.equal(searchPathCount, expectedFuncs.length);
});

test('G1/G2/G3: SQL filtert op eigen huisgenoot_id en actief=true, en behoudt standaard voorkeuren', () => {
  assert.match(sql, /sd_current_huisgenoot_id\(\)/);
  assert.match(sql, /h\.actief = true/);
  assert.match(sql, /WHERE m\.huisgenoot_id = v_my_id/);
  assert.match(sql, /WHERE a\.huisgenoot_id = v_my_id/);
  assert.match(sql, /extensions\.gen_random_bytes\(20\)/);
  assert.match(sql, /toon_huisactiviteiten boolean NOT NULL DEFAULT true/);
  assert.match(sql, /toon_samen_eten_woonkamer boolean NOT NULL DEFAULT false/);
  assert.match(sql, /toon_verjaardagen boolean NOT NULL DEFAULT false/);
  assert.match(sql, /toon_huistaak boolean NOT NULL DEFAULT true/);
});
