'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const anyLogic = require('../public/js/anytimers-logica');

const HUISGENOTEN = [
  { id: 'eline', naam: 'Eline', kleur: '#D96B27', volgorde: 1, actief: true },
  { id: 'annabel', naam: 'Annabel', kleur: '#3F83A8', volgorde: 2, actief: true },
  { id: 'aimee', naam: 'Aimee', kleur: '#4CAF72', volgorde: 3, actief: true },
  { id: 'josse', naam: 'Josse', kleur: '#C98A3A', volgorde: 4, actief: true },
  { id: 'laurens', naam: 'Laurens', kleur: '#D99B26', volgorde: 5, actief: true },
  { id: 'lars', naam: 'Lars', kleur: '#D9534F', volgorde: 6, actief: true },
  { id: 'melchior', naam: 'Melchior', kleur: '#3F83A8', volgorde: 7, actief: true },
  { id: 'jesse', naam: 'Jesse', kleur: '#4CAF72', volgorde: 8, actief: true },
  { id: 'bastiaan', naam: 'Bastiaan', kleur: '#D96B27', volgorde: 9, actief: true },
  { id: 'sophie', naam: 'Sophie', kleur: '#C98A3A', volgorde: 10, actief: true },
  { id: 'dagmar', naam: 'Dagmar', kleur: '#D99B26', volgorde: 11, actief: true }
];

function buildHgMap() {
  const map = {};
  for (const h of HUISGENOTEN) map[h.id] = h;
  return map;
}

// Reken het oude bord uit (vóór omwisseling: rij = houder, kolom = op wie)
function berekenOudBord(anytimers, huisgenoten) {
  const counts = {};
  for (const a of anytimers) {
    if (a.status !== 'beschikbaar') continue;
    const k = a.houder_id + '|' + a.op_id;
    counts[k] = (counts[k] || 0) + 1;
  }
  return huisgenoten.map((houder) =>
    huisgenoten.map((op) => (houder.id === op.id ? null : (counts[houder.id + '|' + op.id] || 0)))
  );
}

function build25AdminAnytimersOudModel() {
  // Exact zoals het oude model was ingevoerd (verkeerde richting):
  // Josse heeft in werkelijkheid 8 anytimers (Annabel:1, Bastiaan:1, Jesse:4, Aimee:1, Lars:1) -> oud opgeslagen met op_id='josse'
  // Annabel heeft in werkelijkheid 1 anytimer op Josse -> oud opgeslagen met houder_id='josse', op_id='annabel'
  // Plus 16 overige rijen zodat het totaal exact 25 is.
  const pairs = [
    ['annabel', 'josse', 1],
    ['bastiaan', 'josse', 1],
    ['jesse', 'josse', 4],
    ['aimee', 'josse', 1],
    ['lars', 'josse', 1],
    ['josse', 'annabel', 1],
    ['eline', 'lars', 2],
    ['laurens', 'melchior', 3],
    ['melchior', 'dagmar', 2],
    ['sophie', 'bastiaan', 2],
    ['dagmar', 'eline', 3],
    ['aimee', 'laurens', 2],
    ['lars', 'jesse', 2]
  ];
  const rows = [];
  let idx = 1;
  for (const [h, o, count] of pairs) {
    for (let k = 0; k < count; k++) {
      rows.push({
        id: `any-${idx++}`,
        houder_id: h,
        op_id: o,
        status: 'beschikbaar',
        bron: 'admin',
        aangemaakt_op: '2026-12-07T18:00:00Z'
      });
    }
  }
  assert.equal(rows.length, 25);
  return rows;
}

test('A4/A5/A6: eenmalige omwisseling behoudt exact bordposities, corrigeert Van mij/Op mij en is idempotent', () => {
  const anytimersOud = build25AdminAnytimersOudModel();
  const correctiesOud = [
    { id: 'c1', houder_id: 'jesse', op_id: 'josse', oud_aantal: 0, nieuw_aantal: 4 },
    { id: 'c2', houder_id: 'josse', op_id: 'annabel', oud_aantal: 0, nieuw_aantal: 1 }
  ];

  // Voeg 1 telefoon-anytimer toe die vóór migratie al in de goede richting is gezet
  const telefoonItem = {
    id: 'any-tel-1',
    houder_id: 'eline',
    op_id: 'sophie',
    status: 'beschikbaar',
    bron: 'telefoon',
    aangemaakt_op: '2026-12-09T12:00:00Z'
  };

  const oudBordZonderTel = berekenOudBord(anytimersOud, HUISGENOTEN);

  // 1e keer draaien (alle 25 admin-rijen)
  const run1 = anyLogic.simuleerEenmaligeOmwisseling({
    instellingen: {},
    anytimers: anytimersOud.concat([telefoonItem]),
    correcties: correctiesOud
  });

  assert.equal(run1.resultaat.uitgevoerd, true);
  assert.equal(run1.resultaat.anytimers_omgewisseld, 25);
  assert.equal(run1.resultaat.correcties_omgewisseld, 2);

  const adminNa = run1.state.anytimers.filter((a) => a.bron === 'admin');
  assert.equal(adminNa.length, 25);

  // A4: het nieuwe bord (kolom = houder, rij = op) geeft voor de 25 omgewisselde rijen
  // exact dezelfde getallen op dezelfde (rij, kolom)-plekken als het oude bord
  const nieuwBord = anyLogic.berekenHuisMatrix(adminNa, HUISGENOTEN);
  for (let r = 0; r < HUISGENOTEN.length; r++) {
    for (let c = 0; c < HUISGENOTEN.length; c++) {
      assert.equal(
        nieuwBord.rows[r].cells[c].aantal,
        oudBordZonderTel[r][c],
        `Cel (${r},${c}) verschilt na omwisseling`
      );
    }
  }

  // A1 check: kolom Josse (index 3), rij Annabel (index 1) = 1
  const josseIdx = HUISGENOTEN.findIndex((h) => h.id === 'josse');
  const annabelIdx = HUISGENOTEN.findIndex((h) => h.id === 'annabel');
  assert.equal(nieuwBord.rows[annabelIdx].op.id, 'annabel');
  assert.equal(nieuwBord.rows[annabelIdx].cells[josseIdx].houder_id, 'josse');
  assert.equal(nieuwBord.rows[annabelIdx].cells[josseIdx].aantal, 1);

  // A6: Josse "Van mij" totaal 8 (Annabel 1, Bastiaan 1, Jesse 4, Aimee 1, Lars 1) en "Op mij" 1 (van Annabel)
  const hgMap = buildHgMap();
  const vanMij = anyLogic.berekenMijnAnytimers(adminNa, 'josse', hgMap);
  const totaalVanMij = vanMij.beschikbaarPerPersoon.reduce((s, g) => s + g.aantal, 0);
  assert.equal(totaalVanMij, 8);
  const perOp = Object.fromEntries(vanMij.beschikbaarPerPersoon.map((g) => [g.op_naam, g.aantal]));
  assert.deepEqual(perOp, { Annabel: 1, Aimee: 1, Lars: 1, Jesse: 4, Bastiaan: 1 });

  const opMij = anyLogic.berekenOpMij(adminNa, 'josse', hgMap);
  assert.deepEqual(opMij.map((g) => [g.houder_naam, g.aantal]), [['Annabel', 1]]);

  // Correctielog is mee omgewisseld
  assert.equal(run1.state.correcties[0].houder_id, 'josse');
  assert.equal(run1.state.correcties[0].op_id, 'jesse');
  assert.equal(run1.state.correcties[1].houder_id, 'annabel');
  assert.equal(run1.state.correcties[1].op_id, 'josse');

  // Telefoon-invoer is ongemoeid gebleven
  const telNa = run1.state.anytimers.find((a) => a.id === 'any-tel-1');
  assert.equal(telNa.houder_id, 'eline');
  assert.equal(telNa.op_id, 'sophie');

  // A5: tweede keer draaien doet niets
  const run2 = anyLogic.simuleerEenmaligeOmwisseling(run1.state);
  assert.equal(run2.resultaat.uitgevoerd, false);
  assert.equal(run2.resultaat.anytimers_omgewisseld, 0);
  assert.equal(run2.resultaat.correcties_omgewisseld, 0);
  assert.deepEqual(run2.state.anytimers, run1.state.anytimers);
  assert.deepEqual(run2.state.correcties, run1.state.correcties);
});
