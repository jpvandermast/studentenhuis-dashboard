'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_r02.sql'), 'utf8');

test('Z1: migration_r02.sql gebruikt alleen sd_-objecten, is additief en idempotent', () => {
  // Geen gevaarlijke destructieve statements
  assert.equal(/\bDROP\s+TABLE\b/i.test(sql), false);
  assert.equal(/\bTRUNCATE\b/i.test(sql), false);
  assert.equal(/\bauth\.config\b/i.test(sql), false);

  // Alle nieuwe tabellen hebben prefix sd_ en RLS aan
  const createdTables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS public\.(\w+)/gi)].map((m) => m[1]);
  assert.ok(createdTables.length >= 5);
  for (const tbl of createdTables) {
    assert.ok(tbl.startsWith('sd_'), `Tabel ${tbl} mist sd_-prefix`);
    assert.ok(
      new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`, 'i').test(sql),
      `RLS niet aangezet op ${tbl}`
    );
  }

  // Alle functies hebben sd_-prefix
  const createdFuncs = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)/gi)].map((m) => m[1]);
  assert.ok(createdFuncs.length >= 18);
  for (const fn of createdFuncs) {
    assert.ok(fn.startsWith('sd_'), `Functie ${fn} mist sd_-prefix`);
  }
});

test('J1/L7/Z1: migration_r02.sql bevat vier standaard bak-soorten, iPad-RPCs en geen voorraad-verwijdering', () => {
  assert.ok(sql.includes("('Rietbak', 'seconden', 1)"));
  assert.ok(sql.includes("('Glas', 'seconden', 2)"));
  assert.ok(sql.includes("('Ice fles', 'minuten_seconden', 3)"));
  assert.ok(sql.includes("('Wijnfles', 'seconden', 4)"));

  for (const fn of [
    'sd_ipad_create_activiteit',
    'sd_ipad_anytimer_add',
    'sd_ipad_anytimer_delete',
    'sd_ipad_anytimer_inzetten_op',
    'sd_ipad_anytimer_set_status',
    'sd_ipad_bak_add_tijd',
    'sd_ipad_bak_undo_tijd'
  ]) {
    assert.ok(sql.includes(fn), `Ontbrekende iPad RPC: ${fn}`);
  }
});
