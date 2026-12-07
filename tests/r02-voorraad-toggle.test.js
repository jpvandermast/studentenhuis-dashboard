'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pk = require('../public/js/product-keuze');

test('D2/D7: voorraad staat standaard uit en isVoorraadActief herkent alleen true', () => {
  assert.equal(pk.isVoorraadActief(null), false);
  assert.equal(pk.isVoorraadActief({}), false);
  assert.equal(pk.isVoorraadActief({ voorraad_bijhouden: false }), false);
  assert.equal(pk.isVoorraadActief({ voorraad_bijhouden: 'true' }), false);
  assert.equal(pk.isVoorraadActief({ voorraad_bijhouden: true }), true);
});

test('D4/D7: bij voorraad UIT verandert voorraad niet en wordt 0/negatief nooit geweigerd', () => {
  // Voorraad 24, uit -> blijft 24, afgetrokken = false
  assert.deepEqual(pk.computeTurfVoorraad(24, 1, false), { nieuweVoorraad: 24, afgetrokken: false });
  assert.deepEqual(pk.computeTurfVoorraad(24, 5, false), { nieuweVoorraad: 24, afgetrokken: false });

  // Voorraad 0 of negatief -> blijft ongewijzigd en wordt toegestaan
  assert.deepEqual(pk.computeTurfVoorraad(0, 1, false), { nieuweVoorraad: 0, afgetrokken: false });
  assert.deepEqual(pk.computeTurfVoorraad(-3, 2, false), { nieuweVoorraad: -3, afgetrokken: false });

  // Undo bij voorraad uit -> raakt voorraad niet
  assert.equal(pk.computeUndoVoorraad(24, 1, true, false), 24);
  assert.equal(pk.computeUndoVoorraad(0, 3, false, false), 0);
});

test('D5/D7: bij voorraad AAN werkt aftrek en ongedaan maken zoals voorheen', () => {
  assert.deepEqual(pk.computeTurfVoorraad(24, 1, true), { nieuweVoorraad: 23, afgetrokken: true });
  assert.deepEqual(pk.computeTurfVoorraad(3, 5, true), { nieuweVoorraad: 0, afgetrokken: true });
  assert.deepEqual(pk.computeTurfVoorraad(0, 1, true), { nieuweVoorraad: 0, afgetrokken: false });

  // Undo zet alleen terug als voorraad_afgetrokken true was
  assert.equal(pk.computeUndoVoorraad(23, 1, true, true), 24);
  assert.equal(pk.computeUndoVoorraad(0, 1, false, true), 0);
});

test('D1/D2/D6: migration_r02.sql bevat sd_instellingen met standaard false, RLS aan en behoudt voorraadkolommen', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_r02.sql'), 'utf8');
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.sd_instellingen'));
  assert.ok(sql.includes("VALUES ('voorraad_bijhouden', 'false'::jsonb)"));
  assert.ok(sql.includes('ALTER TABLE public.sd_instellingen ENABLE ROW LEVEL SECURITY'));
  assert.ok(sql.includes('sd_voorraad_is_actief()'));
  assert.ok(sql.includes('sd_admin_set_voorraad_bijhouden'));
  assert.ok(!/DROP\s+COLUMN\s+voorraad/i.test(sql));
  assert.ok(!/DROP\s+TABLE\s+public\.sd_voorraad_mutaties/i.test(sql));
});
