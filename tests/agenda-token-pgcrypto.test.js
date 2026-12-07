// Regressietest: in Supabase staat pgcrypto in het schema "extensions". Een functie
// met SET search_path = public vindt gen_random_bytes dan niet zonder schema.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('fix-migratie gebruikt extensions.gen_random_bytes', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_fix_agenda_token.sql'), 'utf8').replace(/--.*$/gm, '');
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.sd_get_or_create_agenda_token/);
  assert.match(sql, /extensions\.gen_random_bytes\(/);
  assert.doesNotMatch(sql.replace(/extensions\.gen_random_bytes/g, ''), /gen_random_bytes\(/);
});
