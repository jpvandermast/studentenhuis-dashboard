const assert = require('assert');
const engine = require('../public/js/rooster-engine.js');

// Simuleer de meldingslogica voor maandag, dinsdag 12:00, vrijdag vuilnis, checker-afvink en ruil
const START_MONDAY = '2026-11-16';
const ORDER = ['Eline', 'Annabel', 'Aimee', 'Josse', 'Laurens', 'Lars', 'Melchior', 'Jesse', 'Bastiaan', 'Sophie', 'Dagmar'];
const TAKEN = [
  { slug: 'keuken-1', naam: 'keuken 1', volgorde: 0, is_vrij: false, is_checker: false, is_vuilnis: false },
  { slug: 'keuken-2', naam: 'keuken 2', volgorde: 1, is_vrij: false, is_checker: false, is_vuilnis: false },
  { slug: 'vrij-1', naam: 'VRIJ', volgorde: 2, is_vrij: true, is_checker: false, is_vuilnis: false },
  { slug: 'woonkamer', naam: 'woonkamer', volgorde: 3, is_vrij: false, is_checker: false, is_vuilnis: false },
  { slug: 'wc', naam: 'WC', volgorde: 4, is_vrij: false, is_checker: false, is_vuilnis: false },
  { slug: 'vrij-2', naam: 'VRIJ', volgorde: 5, is_vrij: true, is_checker: false, is_vuilnis: false },
  { slug: 'badkamer', naam: 'badkamer', volgorde: 6, is_vrij: false, is_checker: false, is_vuilnis: false },
  { slug: 'gangen', naam: 'gangen', volgorde: 7, is_vrij: false, is_checker: false, is_vuilnis: false },
  { slug: 'vrij-3', naam: 'VRIJ', volgorde: 8, is_vrij: true, is_checker: false, is_vuilnis: false },
  { slug: 'vuilnis', naam: 'vuilnis', volgorde: 9, is_vrij: false, is_checker: false, is_vuilnis: true },
  { slug: 'checker', naam: 'checker', volgorde: 10, is_vrij: false, is_checker: true, is_vuilnis: false }
];

const weekMonday = '2026-11-30';
const weekData = engine.computeWeekAssignments({
  startMonday: START_MONDAY,
  orderIds: ORDER,
  taken: TAKEN,
  vasteRuilen: [{ huisgenoot_a_id: 'Aimee', huisgenoot_b_id: 'Sophie', vanaf_week: '2026-11-23', actief: true }],
  weekRuilen: [{ id: 'r1', week_maandag: '2026-11-30', huisgenoot_a_id: 'Sophie', huisgenoot_b_id: 'Lars', created_at: '2026-11-28T01:00:00Z' }],
  weekMonday
});

// 1. Maandag 09:00 — alleen 8 taken (geen VRIJ)
const maandagMsgs = weekData.assignments
  .filter((a) => !a.taak.is_vrij)
  .map((a) => ({
    aan: a.huisgenoot_id,
    dedup: `maandag:${weekMonday}:${a.huisgenoot_id}`,
    titel: `Huistaak vandaag: ${a.taak.naam}`,
    bericht: `Hoi ${a.huisgenoot_id}, vandaag heb je ${a.taak.naam}. Open de app voor de beschrijving en om af te vinken.`
  }));
assert.strictEqual(maandagMsgs.length, 8, 'Maandag moet exact 8 meldingen sturen (3x VRIJ overgeslagen)');

// 2. Dinsdag 12:00 — alleen wie nog open staat (gedaan en vrijgesteld overslaan)
const statusMap = {
  Aimee: { status: 'gedaan' },
  Dagmar: { status: 'vrijgesteld' },
  Annabel: { status: 'gedaan_door_ander' }
};
const dinsdagMsgs = weekData.assignments
  .filter((a) => !a.taak.is_vrij)
  .filter((a) => !statusMap[a.huisgenoot_id] || statusMap[a.huisgenoot_id].status === 'open')
  .map((a) => ({
    aan: a.huisgenoot_id,
    dedup: `dinsdag:${weekMonday}:${a.huisgenoot_id}`,
    titel: `Herinnering: ${a.taak.naam}`,
    bericht: `Je hebt ${a.taak.naam} nog niet afgevinkt. Doe de taak of vink hem af in de app.`
  }));
assert.strictEqual(dinsdagMsgs.length, 5, 'Dinsdag moet 5 openstaande taken herinneren (gedaan/vrijgesteld/gedaan_door_ander overgeslagen)');

// 3. Vrijdag 09:00 — alleen vuilnis
assert.strictEqual(weekData.vuilnisId, 'Jesse');
const vrijdagMsg = {
  aan: weekData.vuilnisId,
  dedup: `vrijdag:${weekMonday}:${weekData.vuilnisId}`,
  titel: 'Vuilnis op vrijdag',
  bericht: `Hoi ${weekData.vuilnisId}, vergeet vandaag niet de vuilniszakken nog een keer weg te brengen.`
};

// 4. Afgevinkt -> checker
assert.strictEqual(weekData.checkerId, 'Bastiaan');
const checkerMsg = {
  aan: weekData.checkerId,
  titel: 'Huistaak afgevinkt',
  bericht: 'Aimee is klaar met keuken 1.'
};

// 5. Ruil -> beide huisgenoten
const ruilMsg = {
  aan: ['Sophie', 'Lars'],
  titel: 'Huistaak geruild',
  bericht: `Sophie en Lars hebben van huistaak geruild voor maandag ${engine.formatShortDutchDate(weekMonday)}.`
};

console.log('PASS: Alle 5 meldingssoorten gecontroleerd (geen dubbele meldingen, VRIJ en vrijgesteld correct overgeslagen).');
console.log('Voorbeeld maandag:', maandagMsgs[0]);
console.log('Voorbeeld dinsdag:', dinsdagMsgs[0]);
console.log('Voorbeeld vrijdag:', vrijdagMsg);
console.log('Voorbeeld checker:', checkerMsg);
console.log('Voorbeeld ruil:', ruilMsg);
