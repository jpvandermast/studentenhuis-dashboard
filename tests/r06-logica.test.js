'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const r06 = require('../public/js/r06-logica');

function createMemoryStorage() {
  const data = {};
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; }
  };
}

test('B4/B5: startup pop-up wachtrij toont verjaardag eerst, slaat eigen en geziene items over', () => {
  const storage = createMemoryStorage();
  const now = new Date('2026-12-22T12:00:00Z');
  const huisgenoten = [
    { id: 'hg-josse', naam: 'Josse', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-aimee', naam: 'Aimee', actief: true, verjaardag_dag: 12, verjaardag_maand: 4 }
  ];
  const activiteiten = [
    {
      id: 'act-eigen',
      titel: 'Eigen borrel',
      datum: '2026-12-25',
      gemaakt_door_id: 'hg-josse',
      voor_iedereen: true,
      genodigden: ['hg-josse', 'hg-aimee'],
      aanwezigheid: []
    },
    {
      id: 'act-ander',
      titel: 'Huisavond',
      datum: '2026-12-29',
      gemaakt_door_id: 'hg-aimee',
      voor_iedereen: true,
      genodigden: ['hg-josse', 'hg-aimee'],
      aanwezigheid: []
    }
  ];
  const eetpolls = [
    { id: 'poll-eigen', datum: '2026-12-23', wat: 'Soep', maker_id: 'hg-josse', antwoorden: [] },
    { id: 'poll-ander', datum: '2026-12-24', wat: 'Pasta', maker_id: 'hg-aimee', antwoorden: [] }
  ];

  // iPad toont nooit pop-ups (F9)
  assert.deepEqual(
    r06.getStartupPopupQueue({ mode: 'ipad', myId: 'hg-josse', huisgenoten, activiteiten, eetpolls, nowDate: now }),
    []
  );

  // Mobiel: verjaardag eerst, dan eetpoll (24 dec), dan activiteit (29 dec); eigen items overgeslagen
  const q1 = r06.getStartupPopupQueue({ mode: 'mobiel', myId: 'hg-josse', huisgenoten, activiteiten, eetpolls, nowDate: now, seenIds: {} });
  assert.deepEqual(q1.map((x) => `${x.type}:${x.id}`), ['verjaardag:hg-josse', 'eetpoll:poll-ander', 'activiteit:act-ander']);

  // Na markeren als gezien komt de activiteit/eetpoll bij heropenen niet terug
  r06.markPopupSeen('hg-josse', 'activiteit', 'act-ander', storage);
  r06.markPopupSeen('hg-josse', 'eetpoll', 'poll-ander', storage);
  const seen = r06.readSeenPopupIds('hg-josse', storage);
  huisgenoten[0].verjaardag_dag = 14;
  huisgenoten[0].verjaardag_maand = 5;
  const q2 = r06.getStartupPopupQueue({ mode: 'mobiel', myId: 'hg-josse', huisgenoten, activiteiten, eetpolls, nowDate: now, seenIds: seen });
  assert.equal(q2.length, 0);
});

test('C4: bak-tijd verwijderen alleen door eigenaar, admin of invoerder binnen 60s', () => {
  const nowMs = Date.parse('2026-12-22T20:01:00Z');
  const recentRow = {
    id: 'bt-1',
    huisgenoot_id: 'hg-lars',
    ingevoerd_door: 'hg-josse',
    aangemaakt_op: '2026-12-22T20:00:30Z',
    verwijderd_op: null
  };
  const oldRow = {
    id: 'bt-2',
    huisgenoot_id: 'hg-lars',
    ingevoerd_door: 'hg-josse',
    aangemaakt_op: '2026-12-22T19:50:00Z',
    verwijderd_op: null
  };

  assert.equal(r06.canDeleteBakTijdR06(recentRow, { huisgenootId: 'hg-josse', isAdmin: false }, nowMs), true, 'directe undo binnen 60s');
  assert.equal(r06.canDeleteBakTijdR06(oldRow, { huisgenootId: 'hg-josse', isAdmin: false }, nowMs), false, 'invoerder mag na 60s niet meer verwijderen');
  assert.equal(r06.canDeleteBakTijdR06(oldRow, { huisgenootId: 'hg-lars', isAdmin: false }, nowMs), true, 'eigenaar mag eigen tijd verwijderen');
  assert.equal(r06.canDeleteBakTijdR06(oldRow, { huisgenootId: 'hg-aimee', isAdmin: false }, nowMs), false, 'derde mag niet verwijderen');
  assert.equal(r06.canDeleteBakTijdR06(oldRow, { huisgenootId: null, isAdmin: true }, nowMs), true, 'admin mag verwijderen');
});

test('C6: Laatst ingezet toont max 3 nieuwste incl. oude afgerond zonder undo', () => {
  const hgMap = {
    'hg-josse': { naam: 'Josse', kleur: '#3F83A8' },
    'hg-lars': { naam: 'Lars', kleur: '#2F9E8F' },
    'hg-aimee': { naam: 'Aimee', kleur: '#4CAF72' }
  };
  const list = [
    { id: '1', houder_id: 'hg-josse', op_id: 'hg-lars', status: 'beschikbaar', aangemaakt_op: '2026-12-01T10:00:00Z' },
    { id: '2', houder_id: 'hg-josse', op_id: 'hg-lars', status: 'afgerond', ingezet_op: '2026-12-10T10:00:00Z' },
    { id: '3', houder_id: 'hg-josse', op_id: 'hg-aimee', status: 'ingezet', ingezet_op: '2026-12-15T10:00:00Z' },
    { id: '4', houder_id: 'hg-josse', op_id: 'hg-lars', status: 'afgerond', ingezet_op: '2026-12-18T10:00:00Z' },
    { id: '5', houder_id: 'hg-josse', op_id: 'hg-aimee', status: 'ingezet', ingezet_op: '2026-12-20T10:00:00Z' }
  ];

  const recent = r06.getLaatstIngezetAnytimers(list, 'hg-josse', hgMap, 3);
  assert.equal(recent.length, 3);
  assert.deepEqual(recent.map((x) => x.id), ['5', '4', '3']);
  assert.equal(recent[0].kanOngedaan, true);
  assert.equal(recent[1].kanOngedaan, false, 'oude afgerond kan niet terug');
  assert.equal(recent[2].kanOngedaan, true);
});

test('D5/D7: ruil-aanpassing weigert derden, geen login, verleden week en gedane taak', () => {
  const ruil = {
    id: 'rv-1',
    aanvrager_id: 'hg-josse',
    ontvanger_id: 'hg-sophie',
    items: [{ week_maandag: '2026-12-28', taak_id: 't-1', van_huisgenoot_id: 'hg-josse', naar_huisgenoot_id: 'hg-sophie' }]
  };

  assert.equal(r06.canRequestRuilAanpassing(ruil, null, { currentMonday: '2026-12-21' }).ok, false);
  assert.equal(r06.canRequestRuilAanpassing(ruil, { huisgenootId: 'hg-lars', isAdmin: false }, { currentMonday: '2026-12-21' }).ok, false);
  assert.equal(r06.canRequestRuilAanpassing(ruil, { huisgenootId: 'hg-josse', isAdmin: false }, { currentMonday: '2026-12-21' }).ok, true);
  assert.equal(r06.canRequestRuilAanpassing(ruil, { huisgenootId: 'hg-josse', isAdmin: false }, { currentMonday: '2027-01-04' }).ok, false);
  assert.equal(
    r06.canRequestRuilAanpassing(ruil, { huisgenootId: 'hg-josse', isAdmin: false }, {
      currentMonday: '2026-12-21',
      statussen: [{ week_maandag: '2026-12-28', huisgenoot_id: 'hg-sophie', status: 'gedaan' }]
    }).ok,
    false
  );
  const adminRes = r06.canRequestRuilAanpassing(ruil, { huisgenootId: null, isAdmin: true }, { currentMonday: '2026-12-21', actie: 'terugdraaien' });
  assert.equal(adminRes.ok, true);
  assert.equal(adminRes.direct, true);
});

test('F6: iPad identiteit vervalt bij sluiten venster of na timeout', async () => {
  let expiredReason = null;
  const mgr = r06.createIpadIdentityManager({
    timeoutMs: 40,
    onExpire: (r) => { expiredReason = r; }
  });
  mgr.select({ id: 'hg-josse', naam: 'Josse' });
  assert.equal(mgr.get().naam, 'Josse');
  mgr.onWindowClose();
  assert.equal(mgr.get(), null);
  assert.equal(expiredReason, 'window_close');

  mgr.select({ id: 'hg-lars', naam: 'Lars' });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(mgr.get(), null);
  assert.equal(expiredReason, 'timeout');
});

test('F7: iPad inactiviteit triggert home-reset en admin-sluit', () => {
  let homes = 0;
  let admins = 0;
  const mgr = r06.createIpadInactivityManager({
    homeMs: 50000,
    adminMs: 100000,
    onHomeReset: () => { homes++; },
    onAdminExpire: () => { admins++; }
  });
  mgr.start();
  mgr.setAdminOpen(true);
  mgr.triggerHomeNow();
  mgr.triggerAdminNow();
  mgr.stop();
  assert.equal(homes, 1);
  assert.equal(admins, 1);
});

test('F7: opnieuw start() bij elke hertekening verlengt de 5 minuten niet', async () => {
  let homes = 0;
  const mgr = r06.createIpadInactivityManager({ homeMs: 60, onHomeReset: () => { homes++; } });
  mgr.start();
  const redraw = setInterval(() => mgr.start(), 15);
  await new Promise((r) => setTimeout(r, 200));
  clearInterval(redraw);
  mgr.stop();
  assert.equal(homes, 1);
});

test('F8: iPad automatisch donker 20:00–08:00 Europe/Amsterdam', () => {
  // Wintertijd (CET = UTC+1)
  assert.equal(r06.shouldIpadBeDark(new Date('2026-12-22T18:59:00Z')), false, '19:59 NL is licht');
  assert.equal(r06.shouldIpadBeDark(new Date('2026-12-22T19:00:00Z')), true, '20:00 NL is donker');
  assert.equal(r06.shouldIpadBeDark(new Date('2026-12-23T06:59:00Z')), true, '07:59 NL is donker');
  assert.equal(r06.shouldIpadBeDark(new Date('2026-12-23T07:00:00Z')), false, '08:00 NL is licht');
  const ms = r06.msUntilNextIpadThemeBoundary(new Date('2026-12-22T18:59:00Z'));
  assert.ok(ms > 59000 && ms < 62000, `verwacht ~60s tot 20:00 NL, kreeg ${ms}ms`);
});

test('H2: uitgestelde wachtrij voert commit uit bij flushAll, annuleert bij undo, en roept rollback bij fout', async () => {
  let committed = 0;
  let undone = 0;
  let rolledBack = 0;

  const q = r06.createDeferredActionQueue({ delayMs: 6000 });
  const id1 = q.schedule({
    commit: () => { committed++; },
    undo: () => { undone++; }
  });
  assert.equal(q.cancel(id1), true);
  assert.equal(undone, 1);
  assert.equal(committed, 0);

  q.schedule({ commit: () => { committed++; } });
  await q.flushAll();
  assert.equal(committed, 1);

  q.schedule({
    commit: () => Promise.reject(new Error('netwerkfout')),
    rollback: () => { rolledBack++; }
  });
  await q.flushAll();
  assert.equal(rolledBack, 1);
});
