'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lees = (f) => fs.readFileSync(path.join(__dirname, '..', 'supabase', f), 'utf8');

test('sd_close_month: anon mag niet afsluiten en de controle kijkt naar de aanroeper', () => {
  const sql = lees('migration_fix_close_month_rechten.sql');
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.sd_close_month\(integer, integer\) FROM PUBLIC, anon;/);
  assert.match(sql, /v_nieuw[^;]*current_setting\(''role'', true\)[^;]*session_user IN/);
  assert.doesNotMatch(sql, /GRANT[^;]*\banon\b/);

  // De tekst die de fix vervangt staat precies een keer in de functie uit ronde 01.
  const r01 = lees('migration_r01.sql');
  const functie = r01.slice(r01.indexOf('FUNCTION public.sd_close_month('));
  assert.equal(functie.split("OR current_user IN ('postgres', 'supabase_admin')").length - 1, 1);
});
