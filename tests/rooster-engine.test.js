const assert = require('assert');
const engine = require('../public/js/rooster-engine.js');

const START_MONDAY = '2026-11-16';
const ORDER = [
  'Eline', 'Annabel', 'Aimee', 'Josse', 'Laurens', 'Lars',
  'Melchior', 'Jesse', 'Bastiaan', 'Sophie', 'Dagmar'
];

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

const VASTE_RUILEN = [
  { huisgenoot_a_id: 'Aimee', huisgenoot_b_id: 'Sophie', vanaf_week: '2026-11-23', actief: true }
];

const WEEK_RUILEN = [
  { id: 'r1', week_maandag: '2026-11-30', huisgenoot_a_id: 'Sophie', huisgenoot_b_id: 'Lars', created_at: '2026-11-28T01:00:00Z' },
  { id: 'r2', week_maandag: '2026-12-14', huisgenoot_a_id: 'Aimee', huisgenoot_b_id: 'Sophie', created_at: '2026-11-28T01:01:00Z' },
  { id: 'r3', week_maandag: '2026-12-14', huisgenoot_a_id: 'Lars', huisgenoot_b_id: 'Jesse', created_at: '2026-11-28T01:02:00Z' },
  { id: 'r4', week_maandag: '2026-12-21', huisgenoot_a_id: 'Annabel', huisgenoot_b_id: 'Lars', created_at: '2026-11-28T01:03:00Z' },
  { id: 'r5', week_maandag: '2027-01-18', huisgenoot_a_id: 'Annabel', huisgenoot_b_id: 'Lars', created_at: '2026-11-28T01:04:00Z' }
];

// Alle 11 weken en 11 rijen letterlijk gecontroleerd tegen bijlagen/rooster.jpg
const EXPECTED_BOARD = {
  '2026-11-16': ['Eline', 'Annabel', 'Aimee', 'Josse', 'Laurens', 'Lars', 'Melchior', 'Jesse', 'Bastiaan', 'Sophie', 'Dagmar'],
  '2026-11-23': ['Dagmar', 'Eline', 'Annabel', 'Sophie', 'Josse', 'Laurens', 'Lars', 'Melchior', 'Jesse', 'Bastiaan', 'Aimee'],
  '2026-11-30': ['Aimee', 'Dagmar', 'Eline', 'Annabel', 'Lars', 'Josse', 'Laurens', 'Sophie', 'Melchior', 'Jesse', 'Bastiaan'],
  '2026-12-07': ['Bastiaan', 'Aimee', 'Dagmar', 'Eline', 'Annabel', 'Sophie', 'Josse', 'Laurens', 'Lars', 'Melchior', 'Jesse'],
  '2026-12-14': ['Lars', 'Bastiaan', 'Sophie', 'Dagmar', 'Eline', 'Annabel', 'Aimee', 'Josse', 'Laurens', 'Jesse', 'Melchior'],
  '2026-12-21': ['Melchior', 'Jesse', 'Bastiaan', 'Aimee', 'Dagmar', 'Eline', 'Lars', 'Sophie', 'Josse', 'Laurens', 'Annabel'],
  '2026-12-28': ['Lars', 'Melchior', 'Jesse', 'Bastiaan', 'Aimee', 'Dagmar', 'Eline', 'Annabel', 'Sophie', 'Josse', 'Laurens'],
  '2027-01-04': ['Laurens', 'Lars', 'Melchior', 'Jesse', 'Bastiaan', 'Aimee', 'Dagmar', 'Eline', 'Annabel', 'Sophie', 'Josse'],
  '2027-01-11': ['Josse', 'Laurens', 'Lars', 'Melchior', 'Jesse', 'Bastiaan', 'Aimee', 'Dagmar', 'Eline', 'Annabel', 'Sophie'],
  '2027-01-18': ['Sophie', 'Josse', 'Laurens', 'Annabel', 'Melchior', 'Jesse', 'Bastiaan', 'Aimee', 'Dagmar', 'Eline', 'Lars'],
  '2027-01-25': ['Annabel', 'Sophie', 'Josse', 'Laurens', 'Lars', 'Melchior', 'Jesse', 'Bastiaan', 'Aimee', 'Dagmar', 'Eline']
};

let checkedCells = 0;
for (const [weekMonday, expectedCol] of Object.entries(EXPECTED_BOARD)) {
  const res = engine.computeWeekAssignments({
    startMonday: START_MONDAY,
    orderIds: ORDER,
    taken: TAKEN,
    vasteRuilen: VASTE_RUILEN,
    weekRuilen: WEEK_RUILEN,
    weekMonday
  });
  const actualCol = res.assignments.map((a) => a.huisgenoot_id);
  assert.deepStrictEqual(actualCol, expectedCol, `Week ${weekMonday} komt niet overeen met rooster.jpg`);
  checkedCells += actualCol.length;
}
console.log(`PASS: Alle ${checkedCells} vakjes (11 weken x 11 rijen) van rooster.jpg kloppen exact.`);

// Test 2: ISO-week 53 (2026-12-28 is week 53 van 2026) en jaarwisseling naar 2027-01-04
assert.strictEqual(engine.getISOWeekNumber('2026-12-28'), 53, '2026-12-28 moet ISO-week 53 zijn');
assert.strictEqual(engine.getISOWeekNumber('2027-01-04'), 1, '2027-01-04 moet ISO-week 1 zijn');
assert.strictEqual(engine.getWeekIndex('2026-11-16', '2026-12-28'), 6);
assert.strictEqual(engine.getWeekIndex('2026-11-16', '2027-01-04'), 7);
console.log('PASS: Jaarwisseling en ISO-week 53 kloppen exact.');

// Test 3: Zomertijd- en wintertijdwissel (Europe/Amsterdam)
// Zomertijd 2027: zondag 28 maart 2027; wintertijd 2027: zondag 31 oktober 2027
assert.strictEqual(engine.getWeekIndex('2026-11-16', '2027-03-29'), 19);
assert.strictEqual(engine.getWeekIndex('2026-11-16', '2027-11-01'), 50);
assert.strictEqual(engine.getTaskWeekMonday('2027-03-27'), '2027-03-29', 'Zaterdag voor zomertijd reset naar maandag 29 mrt');
assert.strictEqual(engine.getTaskWeekMonday('2027-03-28'), '2027-03-29', 'Zondag zomertijd hoort bij maandag 29 mrt');
assert.strictEqual(engine.getTaskWeekMonday('2027-10-30'), '2027-11-01', 'Zaterdag voor wintertijd reset naar maandag 1 nov');
assert.strictEqual(engine.getTaskWeekMonday('2027-10-31'), '2027-11-01', 'Zondag wintertijd hoort bij maandag 1 nov');
console.log('PASS: Zomer- en wintertijdwissels verschuiven geen enkele week.');

// Test 4: Taakweek zaterdag t/m vrijdag + afvinken vanaf zondag
assert.strictEqual(engine.getTaskWeekMonday('2026-11-27'), '2026-11-23', 'Vrijdag 27/11 hoort nog bij week 23/11');
assert.strictEqual(engine.getTaskWeekMonday('2026-11-28'), '2026-11-30', 'Zaterdag 28/11 reset naar week 30/11');
assert.strictEqual(engine.canCheckOffOnDate('2026-11-28', '2026-11-30'), false, 'Zaterdag mag nog niet afvinken');
assert.strictEqual(engine.canCheckOffOnDate('2026-11-29', '2026-11-30'), true, 'Zondag mag wel afvinken');
assert.strictEqual(engine.canCheckOffOnDate('2026-11-30', '2026-11-30'), true, 'Maandag mag afvinken');
console.log('PASS: Zaterdag-reset en zondag-afvinkregel kloppen exact.');

// Test 5: Oneindige rotatie (11 weken later herhaalt exact, en een losse ruil beinvloedt volgende week niet)
const w11 = engine.computeWeekAssignments({
  startMonday: START_MONDAY,
  orderIds: ORDER,
  taken: TAKEN,
  vasteRuilen: VASTE_RUILEN,
  weekRuilen: WEEK_RUILEN,
  weekMonday: '2027-02-01'
});
const w22 = engine.computeWeekAssignments({
  startMonday: START_MONDAY,
  orderIds: ORDER,
  taken: TAKEN,
  vasteRuilen: VASTE_RUILEN,
  weekRuilen: WEEK_RUILEN,
  weekMonday: engine.addDays('2027-02-01', 11 * 7)
});
assert.deepStrictEqual(
  w11.assignments.map((a) => a.huisgenoot_id),
  w22.assignments.map((a) => a.huisgenoot_id),
  'Rotatie moet elke 11 weken exact herhalen'
);
assert.strictEqual(w11.assignments[0].huisgenoot_id, 'Eline', 'Na 11 weken begint Eline weer op keuken 1');
console.log('PASS: Oneindige rotatie (11-wekelijkse cyclus) klopt exact.');
