// Regressietest: sd_turven heeft twee FK's naar sd_huisgenoten (huisgenoot_id en
// geturfd_door_id sinds ronde 01). Een embed zonder FK-hint geeft PGRST201.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('embed van sd_huisgenoten vanuit sd_turven gebruikt expliciete FK-hint', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'api.js'), 'utf8');
  const m = src.match(/\.from\('sd_turven'\)\s*\.select\('([^']+)'\)/);
  assert.ok(m, 'select op sd_turven niet gevonden');
  assert.match(m[1], /sd_huisgenoten!sd_turven_huisgenoot_id_fkey\(naam\)/);
  assert.doesNotMatch(m[1], /sd_huisgenoten\(/);
});
