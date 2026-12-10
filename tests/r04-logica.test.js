'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const r04 = require('../public/js/r04-logica');
const vandaagLogica = require('../public/js/vandaag-logica');

test('C1/C3/C5: verjaardagvalidatie weigert ongeldige data en 29 feb schuift naar 28 feb buiten schrikkeljaar', () => {
  assert.equal(r04.isValidBirthday(31, 2).ok, false);
  assert.equal(r04.isValidBirthday(30, 2).ok, false);
  assert.equal(r04.isValidBirthday(31, 4).ok, false);
  assert.equal(r04.isValidBirthday(0, 5).ok, false);
  assert.equal(r04.isValidBirthday(15, 13).ok, false);
  assert.equal(r04.isValidBirthday(null, 5).ok, false);

  assert.equal(r04.isValidBirthday(29, 2).ok, true);
  assert.equal(r04.getBirthdayDateInYear(29, 2, 2028), '2028-02-29'); // schrikkeljaar
  assert.equal(r04.getBirthdayDateInYear(29, 2, 2026), '2026-02-28'); // niet-schrikkeljaar
  assert.equal(r04.getBirthdayDateInYear(14, 5, 2026), '2026-05-14');
  assert.equal(r04.formatBirthdayDutch(14, 5), '14 mei');

  const hgs = [
    { id: '1', naam: 'Josse', actief: true, verjaardag_dag: 29, verjaardag_maand: 2 },
    { id: '2', naam: 'Leeg', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: '3', naam: 'Inactief', actief: false, verjaardag_dag: 29, verjaardag_maand: 2 }
  ];
  const on28Feb = r04.getBirthdaysOnDate(hgs, '2026-02-28');
  assert.deepEqual(on28Feb.map((h) => h.id), ['1']);
  const range = r04.getBirthdaysInRange(hgs, '2026-12-01', '2027-04-01');
  assert.equal(range.length, 1);
  assert.equal(range[0].datum, '2027-02-28');
});

test('D1-D6: eetpoll validatie, open acties, samenvatting (zonder inactieven) en rechten', () => {
  assert.equal(r04.validateEetpoll('2026-12-09', 'Pasta', '2026-12-10').ok, false);
  assert.equal(r04.validateEetpoll('2026-12-10', 'x'.repeat(81), '2026-12-10').ok, false);
  assert.deepEqual(r04.validateEetpoll('2026-12-10', '  Stamppot  ', '2026-12-10'), {
    ok: true,
    datum: '2026-12-10',
    wat: 'Stamppot'
  });

  const hgs = [
    { id: 'hg-1', naam: 'Josse', actief: true },
    { id: 'hg-2', naam: 'Aimee', actief: true },
    { id: 'hg-3', naam: 'Lars', actief: true },
    { id: 'hg-4', naam: 'Oud', actief: false }
  ];
  const polls = [
    {
      id: 'p-oud',
      datum: '2026-12-09',
      maker_id: 'hg-2',
      antwoorden: []
    },
    {
      id: 'p-open',
      datum: '2026-12-12',
      wat: 'Pizza',
      maker_id: 'hg-2',
      antwoorden: [
        { huisgenoot_id: 'hg-2', status: 'ja' },
        { huisgenoot_id: 'hg-3', status: 'misschien' }
      ]
    },
    {
      id: 'p-beantwoord',
      datum: '2026-12-11',
      maker_id: 'hg-1',
      antwoorden: [{ huisgenoot_id: 'hg-1', status: 'ja' }]
    }
  ];

  const openForJosse = r04.getOpenEetpollsForUser(polls, 'hg-1', '2026-12-10');
  assert.deepEqual(openForJosse.map((p) => p.id), ['p-open']);

  const summary = r04.summarizeEetpoll(polls[1], hgs, 'hg-1');
  assert.equal(summary.eatingCount, 1);
  assert.deepEqual(summary.ja.map((h) => h.naam), ['Aimee']);
  assert.deepEqual(summary.misschien.map((h) => h.naam), ['Lars']);
  assert.deepEqual(summary.open.map((h) => h.naam), ['Josse']); // Oud (inactief) telt niet mee
  assert.equal(summary.myStatus, null);

  // Vandaag-integratie: collectOpenActions telt open eetpolls mee
  const actions = vandaagLogica.collectOpenActions({
    activiteiten: [],
    ruilverzoeken: [],
    prikkers: [],
    eetpolls: polls,
    myId: 'hg-1',
    nowDate: new Date('2026-12-10T12:00:00+01:00')
  });
  assert.equal(actions.eetpolls.length, 1);
  assert.equal(actions.totalCount, 1);

  assert.equal(r04.canManageEetpoll(polls[1], { huisgenootId: 'hg-2', isAdmin: false }, 'mobiel'), true);
  assert.equal(r04.canManageEetpoll(polls[1], { huisgenootId: 'hg-1', isAdmin: false }, 'mobiel'), false);
  assert.equal(r04.canManageEetpoll(polls[1], { huisgenootId: 'hg-1', isAdmin: true }, 'mobiel'), true);
  assert.equal(r04.canManageEetpoll(polls[1], { huisgenootId: 'hg-2', isAdmin: true }, 'ipad'), false);
});

test('E1-E5: woonkamer tijden (na middernacht 20:00-01:00, gelijke tijd geweigerd, verleden geweigerd, overlap)', () => {
  const now = new Date('2026-12-10T14:00:00+01:00');

  // 20:00 tot 01:00 -> geaccepteerd (volgende dag, 5 uur)
  const overMid = r04.validateWoonkamerReservering({
    datum: '2026-12-10',
    start_tijd: '20:00',
    eind_tijd: '01:00',
    omschrijving: 'Filmavond met 6 man'
  }, now);
  assert.equal(overMid.ok, true);
  assert.equal(overMid.eind_volgende_dag, true);
  assert.equal(overMid.duur_minuten, 300);

  // 20:00 tot 20:00 -> geweigerd
  const equalTime = r04.validateWoonkamerReservering({
    datum: '2026-12-10',
    start_tijd: '20:00',
    eind_tijd: '20:00',
    omschrijving: 'Test'
  }, now);
  assert.equal(equalTime.ok, false);

  // 20:00 tot 18:00 op dezelfde dag -> geweigerd
  const backwards = r04.validateWoonkamerReservering({
    datum: '2026-12-10',
    start_tijd: '20:00',
    eind_tijd: '18:00',
    omschrijving: 'Test'
  }, now);
  assert.equal(backwards.ok, false);

  // Tijd in het verleden -> geweigerd
  const past = r04.validateWoonkamerReservering({
    datum: '2026-12-10',
    start_tijd: '12:00',
    eind_tijd: '15:00',
    omschrijving: 'Lunch'
  }, now);
  assert.equal(past.ok, false);

  // Overlap over middernacht heen: 10 dec 20:00-01:00 overlapt met 11 dec 00:30-02:00
  const existing = [
    { id: 'w-1', datum: '2026-12-10', start_tijd: '20:00', eind_tijd: '01:00', eind_volgende_dag: true, maker_id: 'hg-1' }
  ];
  const overlap = r04.findOverlappingReserveringen(existing, {
    datum: '2026-12-11',
    start_tijd: '00:30',
    eind_tijd: '02:00',
    eind_volgende_dag: false
  });
  assert.equal(overlap.length, 1);

  // Aansluitend (01:00-03:00) overlapt NIET
  const adjacent = r04.findOverlappingReserveringen(existing, {
    datum: '2026-12-11',
    start_tijd: '01:00',
    eind_tijd: '03:00',
    eind_volgende_dag: false
  });
  assert.equal(adjacent.length, 0);

  // Eigen reservering bewerken negeert zichzelf bij overlap
  const selfEdit = r04.findOverlappingReserveringen(existing, existing[0], 'w-1');
  assert.equal(selfEdit.length, 0);
});

test('F1-F4 & startup pop-up volgorde: boodschappen 24-uursregel en verjaardag-voor-eetpoll pop-up', () => {
  assert.equal(r04.validateBoodschap('   ', 1).ok, false);
  assert.equal(r04.validateBoodschap('Melk', 100).ok, false);
  assert.equal(r04.validateBoodschap('Melk', 0).ok, false);
  assert.deepEqual(r04.validateBoodschap('  Havermelk ', '2'), { ok: true, product: 'Havermelk', aantal: 2 });

  const now = new Date('2026-12-10T15:00:00Z');
  const items = [
    { id: 'b-open', product: 'Koffie', gekocht_op: null, created_at: '2026-12-10T10:00:00Z' },
    { id: 'b-recent', product: 'Bier', gekocht_op: '2026-12-09T16:00:00Z', created_at: '2026-12-09T10:00:00Z' }, // 23u geleden -> zichtbaar
    { id: 'b-oud', product: 'Kaas', gekocht_op: '2026-12-09T14:00:00Z', created_at: '2026-12-08T10:00:00Z' } // 25u geleden -> weg
  ];
  const visible = r04.getVisibleBoodschappen(items, now);
  assert.deepEqual(visible.map((i) => i.id), ['b-open', 'b-recent']);
  assert.equal(r04.countOpenBoodschappen(items), 1);

  // Startup pop-up: verjaardag altijd eerst, iPad nooit pop-ups
  const popup1 = r04.getNextStartupPopup({
    mode: 'mobiel',
    myId: 'hg-1',
    todayStr: '2026-12-10',
    huisgenoten: [{ id: 'hg-1', naam: 'Josse', actief: true, verjaardag_dag: null, verjaardag_maand: null }],
    eetpolls: [{ id: 'p-1', datum: '2026-12-11', antwoorden: [] }]
  });
  assert.equal(popup1.type, 'verjaardag');

  const popup2 = r04.getNextStartupPopup({
    mode: 'mobiel',
    myId: 'hg-1',
    todayStr: '2026-12-10',
    huisgenoten: [{ id: 'hg-1', naam: 'Josse', actief: true, verjaardag_dag: 14, verjaardag_maand: 5 }],
    eetpolls: [{ id: 'p-1', datum: '2026-12-11', antwoorden: [] }]
  });
  assert.equal(popup2.type, 'eetpoll');

  const popupIpad = r04.getNextStartupPopup({
    mode: 'ipad',
    myId: 'hg-1',
    todayStr: '2026-12-10',
    huisgenoten: [{ id: 'hg-1', naam: 'Josse', actief: true, verjaardag_dag: null, verjaardag_maand: null }],
    eetpolls: [{ id: 'p-1', datum: '2026-12-11', antwoorden: [] }]
  });
  assert.equal(popupIpad, null);
});
