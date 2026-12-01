const assert = require('assert');
const fs = require('fs');
const path = require('path');
const engine = require('../public/js/rooster-engine.js');

const START_MONDAY = '2026-11-16';
const ORDER = [
  'Eline', 'Annabel', 'Aimee', 'Josse', 'Laurens', 'Lars',
  'Melchior', 'Jesse', 'Bastiaan', 'Sophie', 'Dagmar'
];

const TAKEN = [
  { id: 't-k1', slug: 'keuken-1', naam: 'keuken 1', volgorde: 0, is_vrij: false, is_checker: false, is_vuilnis: false, uitvoerdagen: [1] },
  { id: 't-k2', slug: 'keuken-2', naam: 'keuken 2', volgorde: 1, is_vrij: false, is_checker: false, is_vuilnis: false, uitvoerdagen: [1] },
  { id: 't-v1', slug: 'vrij-1', naam: 'VRIJ', volgorde: 2, is_vrij: true, is_checker: false, is_vuilnis: false, uitvoerdagen: [1] },
  { id: 't-wk', slug: 'woonkamer', naam: 'woonkamer', volgorde: 3, is_vrij: false, is_checker: false, is_vuilnis: false, uitvoerdagen: [1] },
  { id: 't-wc', slug: 'wc', naam: 'WC', volgorde: 4, is_vrij: false, is_checker: false, is_vuilnis: false, uitvoerdagen: [1] },
  { id: 't-v2', slug: 'vrij-2', naam: 'VRIJ', volgorde: 5, is_vrij: true, is_checker: false, is_vuilnis: false, uitvoerdagen: [1] },
  { id: 't-bk', slug: 'badkamer', naam: 'badkamer', volgorde: 6, is_vrij: false, is_checker: false, is_vuilnis: false, uitvoerdagen: [1] },
  { id: 't-gn', slug: 'gangen', naam: 'gangen', volgorde: 7, is_vrij: false, is_checker: false, is_vuilnis: false, uitvoerdagen: [1] },
  { id: 't-v3', slug: 'vrij-3', naam: 'VRIJ', volgorde: 8, is_vrij: true, is_checker: false, is_vuilnis: false, uitvoerdagen: [1] },
  { id: 't-vl', slug: 'vuilnis', naam: 'vuilnis', volgorde: 9, is_vrij: false, is_checker: false, is_vuilnis: true, uitvoerdagen: [1, 5] },
  { id: 't-ch', slug: 'checker', naam: 'checker', volgorde: 10, is_vrij: false, is_checker: true, is_vuilnis: false, uitvoerdagen: [1] }
];

const VASTE_RUILEN = [
  { huisgenoot_a_id: 'Aimee', huisgenoot_b_id: 'Sophie', vanaf_week: '2026-11-23', actief: true }
];

// --- 1. Simuleer ruilverzoek levenscyclus (verzoek, goedkeuren, afwijzen, intrekken, vervallen, admin-ruil) ---

class SwapStore {
  constructor() {
    this.requests = [];
    this.overdrachten = [];
  }

  createRequest({ aanvragerId, ontvangerId, items, isAdmin = false, currentMonday = '2026-11-30' }) {
    if (!items || items.length === 0) throw new Error('Beide kanten leeg mag niet');
    const maxMonday = engine.addDays(currentMonday, 84);
    for (const it of items) {
      if (it.week_maandag < currentMonday || it.week_maandag > maxMonday) {
        throw new Error('Buiten 12 weken bereik');
      }
    }
    const req = {
      id: 'rv-' + (this.requests.length + 1),
      aanvrager_id: aanvragerId,
      ontvanger_id: ontvangerId,
      items,
      status: isAdmin ? 'goedgekeurd' : 'open',
      is_admin_ruil: isAdmin,
      created_at: new Date().toISOString()
    };
    this.requests.push(req);
    if (isAdmin) {
      for (const it of items) {
        this.overdrachten.push({ ...it, ruilverzoek_id: req.id, ongedaan_op: null, created_at: req.created_at });
      }
    }
    return req;
  }

  respond(id, actie, actorId, currentMonday = '2026-11-30') {
    const req = this.requests.find((r) => r.id === id);
    assert(req && req.status === 'open', 'Verzoek moet open zijn');
    if (actie === 'intrekken') {
      assert.strictEqual(actorId, req.aanvrager_id, 'Alleen aanvrager mag intrekken');
      req.status = 'ingetrokken';
      return req;
    }
    assert.strictEqual(actorId, req.ontvanger_id, 'Alleen ontvanger mag goedkeuren/afwijzen');
    if (actie === 'afwijzen') {
      req.status = 'afgewezen';
      return req;
    }
    if (req.items.some((it) => it.week_maandag < currentMonday)) {
      req.status = 'vervallen';
      return req;
    }
    req.status = 'goedgekeurd';
    for (const it of req.items) {
      this.overdrachten.push({ ...it, ruilverzoek_id: req.id, ongedaan_op: null, created_at: new Date().toISOString() });
    }
    return req;
  }
}

const store = new SwapStore();

// Test 1a: Beide kanten leeg wordt geblokkeerd
assert.throws(() => store.createRequest({ aanvragerId: 'Josse', ontvangerId: 'Lars', items: [] }), /Beide kanten leeg/);

// Test 1b: Verzoek over verschillende weken -> pas na goedkeuring verandert rooster
const baseW1 = engine.computeWeekAssignments({ startMonday: START_MONDAY, orderIds: ORDER, taken: TAKEN, vasteRuilen: VASTE_RUILEN, weekMonday: '2026-12-07' });
const baseW2 = engine.computeWeekAssignments({ startMonday: START_MONDAY, orderIds: ORDER, taken: TAKEN, vasteRuilen: VASTE_RUILEN, weekMonday: '2026-12-14' });
const josseTaskW1 = baseW1.byPersonTasks['Josse'][0].taak; // badkamer
const elineTaskW2 = baseW2.byPersonTasks['Eline'][0].taak; // WC (Eline heeft ook al een taak in 2026-12-07: woonkamer)

const itemsCrossWeek = [
  { week_maandag: '2026-12-07', taak_id: josseTaskW1.id, taak_naam: josseTaskW1.naam, van_huisgenoot_id: 'Josse', naar_huisgenoot_id: 'Eline' },
  { week_maandag: '2026-12-14', taak_id: elineTaskW2.id, taak_naam: elineTaskW2.naam, van_huisgenoot_id: 'Eline', naar_huisgenoot_id: 'Josse' }
];

// Waarschuwing bij dubbele taak in dezelfde week (Eline krijgt in w1 zowel woonkamer als badkamer)
const warnings = engine.findDoubleTaskWarnings({
  startMonday: START_MONDAY, orderIds: ORDER, taken: TAKEN, vasteRuilen: VASTE_RUILEN, overdrachten: []
}, itemsCrossWeek);
assert(warnings.some((w) => w.huisgenoot_id === 'Eline' && w.week_maandag === '2026-12-07' && w.count === 2), 'Dubbele-taak waarschuwing voor Eline in week 2026-12-07 verwacht');

const rv1 = store.createRequest({ aanvragerId: 'Josse', ontvangerId: 'Eline', items: itemsCrossWeek });
assert.strictEqual(rv1.status, 'open');
assert.strictEqual(store.overdrachten.length, 0, 'Voor goedkeuring mag het rooster niet veranderen');

// Goedkeuren door ontvanger
store.respond(rv1.id, 'goedkeuren', 'Eline');
assert.strictEqual(rv1.status, 'goedgekeurd');
const afterW1 = engine.computeWeekAssignments({ startMonday: START_MONDAY, orderIds: ORDER, taken: TAKEN, vasteRuilen: VASTE_RUILEN, overdrachten: store.overdrachten, weekMonday: '2026-12-07' });
assert.strictEqual(afterW1.byPersonTasks['Josse'].length, 0, 'Josse is nu vrij in week 2026-12-07');
assert.strictEqual(afterW1.byPersonTasks['Eline'].length, 2, 'Eline heeft nu 2 taken in week 2026-12-07');
// Vaste ruil Aimee <-> Sophie blijft ongewijzigd werken
assert.strictEqual(afterW1.byPersonTasks['Aimee'][0].taak.slug, 'keuken-2');

// Test 1c: Afwijzen
const rv2 = store.createRequest({
  aanvragerId: 'Eline',
  ontvangerId: 'Dagmar',
  items: [{ week_maandag: '2026-12-21', taak_id: 't-gn', taak_naam: 'gangen', van_huisgenoot_id: 'Eline', naar_huisgenoot_id: 'Dagmar' }]
});
store.respond(rv2.id, 'afwijzen', 'Dagmar');
assert.strictEqual(rv2.status, 'afgewezen');

// Test 1d: Intrekken door aanvrager
const rv3 = store.createRequest({
  aanvragerId: 'Eline',
  ontvangerId: 'Dagmar',
  items: [{ week_maandag: '2026-12-21', taak_id: 't-gn', taak_naam: 'gangen', van_huisgenoot_id: 'Eline', naar_huisgenoot_id: 'Dagmar' }]
});
store.respond(rv3.id, 'intrekken', 'Eline');
assert.strictEqual(rv3.status, 'ingetrokken');

// Test 1e: Vervallen wanneer week voorbij is
const rv4 = store.createRequest({
  aanvragerId: 'Eline',
  ontvangerId: 'Dagmar',
  items: [{ week_maandag: '2026-12-07', taak_id: 't-wk', taak_naam: 'woonkamer', van_huisgenoot_id: 'Eline', naar_huisgenoot_id: 'Dagmar' }]
});
store.respond(rv4.id, 'goedkeuren', 'Dagmar', '2026-12-14');
assert.strictEqual(rv4.status, 'vervallen', 'Verzoek voor verlopen week moet vervallen');

// Test 1f: Admin-ruil staat direct vast zonder goedkeuring
const prevCount = store.overdrachten.length;
const rvAdmin = store.createRequest({
  aanvragerId: 'Melchior',
  ontvangerId: 'Jesse',
  items: [{ week_maandag: '2027-01-04', taak_id: 't-k1', taak_naam: 'keuken 1', van_huisgenoot_id: 'Melchior', naar_huisgenoot_id: 'Jesse' }],
  isAdmin: true
});
assert.strictEqual(rvAdmin.status, 'goedgekeurd');
assert.strictEqual(store.overdrachten.length, prevCount + 1, 'Admin-ruil moet direct in overdrachten staan');
console.log('PASS: 12-weken ruilen (verzoek, goedkeuren, afwijzen, intrekken, vervallen, dubbel-taak-waarschuwing, admin-ruil) geslaagd.');

// --- 2. Uitvoerdagen (maandag standaard, vuilnis maandag én vrijdag) ---
const stdDates = engine.getTaskDatesForWeek('2026-11-30', [1]);
assert.deepStrictEqual(stdDates, [{ weekday: 1, dateStr: '2026-11-30' }]);
const vuilnisDates = engine.getTaskDatesForWeek('2026-11-30', [1, 5]);
assert.deepStrictEqual(vuilnisDates, [
  { weekday: 1, dateStr: '2026-11-30' },
  { weekday: 5, dateStr: '2026-12-04' }
]);
console.log('PASS: Uitvoerdagen (standaard maandag, vuilnis maandag + vrijdag) kloppen exact.');

// --- 3. RLS & Beveiligingsaudit op migration_ronde_2.sql en server routes ---
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_ronde_2.sql'), 'utf8');
const requiredRlsTables = [
  'sd_ruilverzoeken',
  'sd_taak_overdrachten',
  'sd_activiteiten',
  'sd_agenda_tokens',
  'sd_persoonlijke_mail_logs'
];
for (const tbl of requiredRlsTables) {
  assert(sql.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY`), `RLS ontbreekt op ${tbl}`);
  assert(sql.includes(`CREATE POLICY ${tbl}_admin`), `Admin-write policy ontbreekt op ${tbl}`);
}
assert(sql.includes("DELETE FROM public.sd_admins\nWHERE lower(email) = 'josse.mast@gmail.com'"), 'josse.mast@gmail.com moet uit sd_admins worden gehaald');
assert(sql.includes("WHERE lower(u.email) = 'huizesimba1@gmail.com'"), 'huizesimba1@gmail.com moet in sd_admins worden gezet');
assert(sql.includes('IF NOT v_is_admin THEN'), 'sd_create_ruilverzoek moet admin-rechten afdwingen bij p_is_admin');

const createAccSrc = fs.readFileSync(path.join(__dirname, '..', 'api', 'admin', 'create-account.js'), 'utf8');
assert(createAccSrc.includes('verifyAdminFromJwt') && createAccSrc.includes('sd_admins'), 'create-account.js moet admin-JWT verifiëren tegen sd_admins');
assert(createAccSrc.includes('email_confirm: true'), 'create-account.js moet e-mail direct bevestigen zonder Supabase-mails');
console.log('PASS: RLS-beleid, admin-overdracht en server-side admin-beveiliging geverifieerd.');
