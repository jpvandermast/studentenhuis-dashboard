'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const engine = require('../public/js/rooster-engine');
const r06 = require('../public/js/r06-logica');
const r05 = require('../public/js/r05-logica');

function mockResp(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() { return typeof data === 'string' ? data : JSON.stringify(data); },
    async json() { return data; }
  };
}

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(d) { this.body = d; return this; }
  };
}

test('B2/B3/B5: dagregels op zo 27, wo 30, do 31 dec, vr 1, za 2, zo 3 en ma 4 jan', () => {
  const wk = '2026-12-28';
  // Maandagbeurt: zo 27 t/m vr 1
  assert.equal(engine.canToggleBeurtOnDate('2026-12-26', wk, 'maandag').ok, false);
  assert.equal(engine.canToggleBeurtOnDate('2026-12-27', wk, 'maandag').ok, true);
  assert.equal(engine.canToggleBeurtOnDate('2027-01-01', wk, 'maandag').ok, true);
  assert.equal(engine.canToggleBeurtOnDate('2027-01-02', wk, 'maandag').ok, false);

  // Vrijdagbeurt: do 31 t/m zo 3
  assert.equal(engine.canToggleBeurtOnDate('2026-12-30', wk, 'vrijdag').ok, false);
  assert.equal(engine.canToggleBeurtOnDate('2026-12-30', wk, 'vrijdag').reason, 'Kan vanaf donderdag');
  assert.equal(engine.canToggleBeurtOnDate('2026-12-31', wk, 'vrijdag').ok, true);
  assert.equal(engine.canToggleBeurtOnDate('2027-01-01', wk, 'vrijdag').ok, true);
  assert.equal(engine.canToggleBeurtOnDate('2027-01-02', wk, 'vrijdag').ok, true);
  assert.equal(engine.canToggleBeurtOnDate('2027-01-03', wk, 'vrijdag').ok, true);
  assert.equal(engine.canToggleBeurtOnDate('2027-01-04', wk, 'vrijdag').ok, false);

  // Checker allowEarly: mag op wo 30, niet na ma 4
  assert.equal(engine.canToggleBeurtOnDate('2026-12-30', wk, 'vrijdag', { allowEarly: true }).ok, true);
  assert.equal(engine.canToggleBeurtOnDate('2027-01-04', wk, 'vrijdag', { allowEarly: true }).ok, false);

  // Admin mag altijd
  assert.equal(engine.canToggleBeurtOnDate('2026-12-26', wk, 'vrijdag', { isAdmin: true }).ok, true);
  assert.equal(engine.canToggleBeurtOnDate('2027-01-10', wk, 'vrijdag', { isAdmin: true }).ok, true);

  // Enkel: vanaf zondag, geen einddatum
  assert.equal(engine.canToggleBeurtOnDate('2026-12-26', wk, 'enkel').ok, false);
  assert.equal(engine.canToggleBeurtOnDate('2026-12-27', wk, 'enkel').ok, true);
  assert.equal(engine.canToggleBeurtOnDate('2027-01-20', wk, 'enkel').ok, true);

  // B5: vorige week vrijdag alleen op zaterdag en zondag, mits >= startweek
  assert.equal(engine.isPreviousWeekFridayVisible('2027-01-01', '2026-12-28', '2026-12-28'), false);
  assert.equal(engine.isPreviousWeekFridayVisible('2027-01-02', '2027-01-04', '2026-12-28'), true);
  assert.equal(engine.isPreviousWeekFridayVisible('2027-01-03', '2027-01-04', '2026-12-28'), true);
  assert.equal(engine.isPreviousWeekFridayVisible('2027-01-04', '2027-01-04', '2026-12-28'), false);
  // Vóór startweek: niet tonen
  assert.equal(engine.isPreviousWeekFridayVisible('2027-01-02', '2027-01-04', '2027-01-04'), false);
});

test('A1-A4/B4/B5: buildWeekTaskStatusRows houdt taken los, telt vuilnis pas bij 2 van 2 en toont vorige week', () => {
  const tBad = { id: 't-bad', slug: 'badkamer', naam: 'badkamer', is_vrij: false, is_vuilnis: false, is_checker: false };
  const tWoon = { id: 't-woon', slug: 'woonkamer', naam: 'woonkamer', is_vrij: false, is_vuilnis: false, is_checker: false };
  const tVuil = { id: 't-vuil', slug: 'vuilnis', naam: 'vuilnis', is_vrij: false, is_vuilnis: true, is_checker: false };
  const tChk = { id: 't-chk', slug: 'checker', naam: 'checker', is_vrij: false, is_vuilnis: false, is_checker: true };

  // Josse heeft badkamer + woonkamer; badkamer is gedaan, woonkamer open. Lars heeft vuilnis (alleen maandag gedaan).
  const state = {
    huidige_week_maandag: '2026-12-28',
    amsterdam_date: '2026-12-31',
    r08_startweek: '2026-12-28',
    beurt_statussen: [
      { week_maandag: '2026-12-28', taak_id: 't-bad', beurt: 'enkel', status: 'gedaan' },
      { week_maandag: '2026-12-28', taak_id: 't-vuil', beurt: 'maandag', status: 'gedaan' }
    ]
  };
  const assignments = [
    { taak: tBad, huisgenoot_id: 'hg-josse' },
    { taak: tWoon, huisgenoot_id: 'hg-josse' },
    { taak: tVuil, huisgenoot_id: 'hg-lars' },
    { taak: tChk, huisgenoot_id: 'hg-aimee' }
  ];

  const ws = r06.buildWeekTaskStatusRows({ state, weekMonday: '2026-12-28', assignments, todayStr: '2026-12-31' });
  assert.equal(ws.byTaakId['t-bad'].badge.label, 'Gedaan');
  assert.equal(ws.byTaakId['t-woon'].badge.label, 'Nog open');
  assert.equal(ws.byTaakId['t-vuil'].summaryStatus, '1_van_2');
  assert.equal(ws.byTaakId['t-vuil'].badge.label, '1 van 2');
  assert.equal(ws.checkableTotal, 3);
  assert.equal(ws.checkableDone, 1); // alleen badkamer, vuilnis is nog 1 van 2

  // Vrijdag ook gedaan -> 2 van 2 -> telt nu mee!
  state.beurt_statussen.push({ week_maandag: '2026-12-28', taak_id: 't-vuil', beurt: 'vrijdag', status: 'gedaan' });
  const ws2 = r06.buildWeekTaskStatusRows({ state, weekMonday: '2026-12-28', assignments, todayStr: '2026-12-31' });
  assert.equal(ws2.byTaakId['t-vuil'].badge.label, 'Gedaan');
  assert.equal(ws2.checkableDone, 2);

  // Ruil terugdraaien: badkamer is gedaan, maar ruil ging over woonkamer -> mag wel!
  const canUndoOpen = r06.canRequestRuilAanpassing(
    { aanvrager_id: 'hg-josse', ontvanger_id: 'hg-lars', items: [{ week_maandag: '2026-12-28', taak_id: 't-woon', van_huisgenoot_id: 'hg-lars', naar_huisgenoot_id: 'hg-josse' }] },
    { huisgenootId: 'hg-josse' },
    { currentMonday: '2026-12-28', beurtStatussen: state.beurt_statussen, r08Startweek: '2026-12-28' }
  );
  assert.equal(canUndoOpen.ok, true);

  // Ruil voor badkamer (die al gedaan is) -> geweigerd!
  const canUndoDone = r06.canRequestRuilAanpassing(
    { aanvrager_id: 'hg-josse', ontvanger_id: 'hg-lars', items: [{ week_maandag: '2026-12-28', taak_id: 't-bad', van_huisgenoot_id: 'hg-lars', naar_huisgenoot_id: 'hg-josse' }] },
    { huisgenootId: 'hg-josse' },
    { currentMonday: '2026-12-28', beurtStatussen: state.beurt_statussen, r08Startweek: '2026-12-28' }
  );
  assert.equal(canUndoDone.ok, false);
});

test('A5/C1-C5: cron.js ma/di (2 taken), vr (gedaan overslaan), za (vorige week + ruil), dubbele run, terugval & foutstop', async () => {
  const prevEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    CRON_SECRET: process.env.CRON_SECRET
  };
  const origFetch = global.fetch;

  process.env.SUPABASE_URL = 'https://mock.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-key';
  process.env.CRON_SECRET = 'test-secret-r08';

  const hgs = [
    { id: 'hg-1', naam: 'Josse', verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-2', naam: 'Lars', verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-3', naam: 'Annabel', verjaardag_dag: null, verjaardag_maand: null }
  ];
  const taken = [
    { id: 't-bad', slug: 'badkamer', naam: 'badkamer', is_vrij: false, is_vuilnis: false, is_checker: false, volgorde: 0 },
    { id: 't-woon', slug: 'woonkamer', naam: 'woonkamer', is_vrij: false, is_vuilnis: false, is_checker: false, volgorde: 1 },
    { id: 't-vuil', slug: 'vuilnis', naam: 'vuilnis', is_vrij: false, is_vuilnis: true, is_checker: false, volgorde: 2 }
  ];

  // Week 2026-12-28 (w=0): Josse=badkamer, Lars=woonkamer, Annabel=vuilnis
  // Overdracht: Josse krijgt OOK woonkamer van Lars (dus Josse heeft 2 taken!).
  // En Lars krijgt vuilnis van Annabel (ruil halverwege de week!).
  let overdrachten = [
    { week_maandag: '2026-12-28', taak_id: 't-woon', van_huisgenoot_id: 'hg-2', naar_huisgenoot_id: 'hg-1', ongedaan_op: null, created_at: '2026-12-27T10:00:00Z' },
    { week_maandag: '2026-12-28', taak_id: 't-vuil', van_huisgenoot_id: 'hg-3', naar_huisgenoot_id: 'hg-2', ongedaan_op: null, created_at: '2026-12-29T10:00:00Z' }
  ];
  let beurtStatussen = [
    { week_maandag: '2026-12-28', taak_id: 't-bad', beurt: 'enkel', status: 'gedaan' }
  ];
  let beurtMode = 'ok'; // 'ok' | 'missing' | 'error'
  const dedupKeys = new Set();

  global.fetch = async (url, opts = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/sd_rooster_config')) {
      return mockResp(200, [{
        id: 1, start_maandag: '2026-12-28', huisgenoot_volgorde: ['hg-1', 'hg-2', 'hg-3'],
        maandag_uur: '17:00', dinsdag_uur: '17:00', vrijdag_uur: '17:00', meldingen_gepauzeerd: false
      }]);
    }
    if (u.includes('/sd_huistaken')) return mockResp(200, taken);
    if (u.includes('/sd_vaste_ruilen')) return mockResp(200, []);
    if (u.includes('/sd_taak_ruilen')) return mockResp(200, []);
    if (u.includes('/sd_taak_overdrachten')) {
      const m = /week_maandag=eq\.([^&]+)/.exec(u);
      return mockResp(200, overdrachten.filter((o) => !m || o.week_maandag === m[1]));
    }
    if (u.includes('/sd_taak_statussen')) return mockResp(200, []);
    if (u.includes('/sd_taak_beurt_statussen')) {
      if (beurtMode === 'missing') return mockResp(404, { code: 'PGRST205', message: "Could not find the table 'public.sd_taak_beurt_statussen'" });
      if (beurtMode === 'error') return mockResp(500, { message: 'Database timeout' });
      const m = /week_maandag=eq\.([^&]+)/.exec(u);
      return mockResp(200, beurtStatussen.filter((b) => !m || b.week_maandag === m[1]));
    }
    if (u.includes('/sd_instellingen')) return mockResp(200, [{ sleutel: 'r08_startweek', waarde: '2026-12-28' }]);
    if (u.includes('/sd_huisgenoten')) return mockResp(200, hgs);
    if (u.includes('/sd_datumprikkers')) return mockResp(200, []);
    if (u.includes('/sd_datumprikker_genodigden')) return mockResp(200, []);
    if (u.includes('/sd_datumprikker_antwoorden')) return mockResp(200, []);
    if (u.includes('/sd_push_abonnementen')) return mockResp(200, []);
    if (u.includes('/sd_melding_logs') && (!opts.method || opts.method === 'GET')) {
      const m = /dedup_key=eq\.([^&]+)/.exec(u);
      return mockResp(200, (m && dedupKeys.has(m[1])) ? [{ id: 'log-1' }] : []);
    }
    if (u.includes('/sd_melding_logs') && opts.method === 'POST') {
      const b = JSON.parse(opts.body);
      if (b.dedup_key) dedupKeys.add(b.dedup_key);
      return mockResp(201, {});
    }
    return mockResp(200, []);
  };

  try {
    const cron = require('../api/notifications/cron');
    async function runAt(iso) {
      const req = { method: 'GET', headers: { authorization: 'Bearer test-secret-r08' }, query: { dry_run: '1', date: iso }, body: {} };
      const res = makeRes();
      await cron(req, res);
      return res;
    }

    // 1. Maandag 28 dec 17:05 -> Josse krijgt 1 melding met BEIDE taken ("badkamer en woonkamer")
    const ma = await runAt('2026-12-28T17:05:00+01:00');
    assert.equal(ma.statusCode, 200);
    const maJosse = ma.body.dispatched.filter((d) => d.soort === 'maandag' && d.naam === 'Josse');
    assert.equal(maJosse.length, 1);
    assert.equal(maJosse[0].taak, 'badkamer en woonkamer');

    // 2. Dinsdag 29 dec 17:05 -> badkamer is gedaan, dus Josse krijgt herinnering voor ALLÉÉN woonkamer!
    const di = await runAt('2026-12-29T17:05:00+01:00');
    assert.equal(di.statusCode, 200);
    const diJosse = di.body.dispatched.filter((d) => d.soort === 'dinsdag_herinnering' && d.naam === 'Josse');
    assert.equal(diJosse.length, 1);
    assert.equal(diJosse[0].taak, 'woonkamer');

    // 3. Vrijdag 1 jan 17:05 -> Lars (na ruil) krijgt vrijdagmelding; als vrijdag gedaan is, niet!
    const vr1 = await runAt('2027-01-01T17:05:00+01:00');
    assert.equal(vr1.body.dispatched.filter((d) => d.soort === 'vrijdag_vuilnis' && d.naam === 'Lars').length, 1);

    beurtStatussen.push({ week_maandag: '2026-12-28', taak_id: 't-vuil', beurt: 'vrijdag', status: 'gedaan' });
    const vr2 = await runAt('2027-01-01T17:05:00+01:00');
    assert.equal(vr2.body.dispatched.filter((d) => d.soort === 'vrijdag_vuilnis').length, 0);

    // 4. Zaterdag 2 jan 17:05 -> met open vrijdagbeurt krijgt Lars (eigenaar van week 28 dec na ruil) zaterdag_vuilnis!
    beurtStatussen = beurtStatussen.filter((b) => b.beurt !== 'vrijdag');
    const za = await runAt('2027-01-02T17:05:00+01:00');
    assert.equal(za.statusCode, 200);
    const zaItems = za.body.dispatched.filter((d) => d.soort === 'zaterdag_vuilnis');
    assert.equal(zaItems.length, 1);
    assert.equal(zaItems[0].naam, 'Lars');

    // 5. Ontbrekende tabel (vóór migratie): valt netjes terug op sd_taak_statussen
    beurtMode = 'missing';
    const fb = await runAt('2026-12-29T17:05:00+01:00');
    assert.equal(fb.statusCode, 200);

    // 6. Andere fout (500): stopt en stuurt niets!
    beurtMode = 'error';
    const errRes = await runAt('2026-12-29T17:05:00+01:00');
    assert.equal(errRes.statusCode, 500);
  } finally {
    global.fetch = origFetch;
    Object.assign(process.env, prevEnv);
  }
});

test('C5: r05-logica & r05-ui ondersteunen zaterdag_vuilnis', () => {
  assert.deepEqual(r05.getNotificationTarget({ soort: 'zaterdag_vuilnis' }), { view: 'taken', subtab: 'mijn', label: 'Mijn taak' });
  assert.equal(r05.getNotificationCategoryLabel('zaterdag_vuilnis'), 'Huistaak');
  assert.equal(r05.getPushOptionsForSoort('zaterdag_vuilnis').urgency, 'high');
  const uiSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'r05-ui.js'), 'utf8');
  assert.match(uiSrc, /zaterdag_vuilnis/);
});

test('G1 & SQL-hygiëne: migration_r08.sql raakt sd_close_month niet, gebruikt alleen sd_ en app.css heeft geen losse hex-kleuren', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_r08.sql'), 'utf8');
  assert.doesNotMatch(sql, /CREATE OR REPLACE FUNCTION public\.sd_close_month/i);
  assert.doesNotMatch(sql, /\bcurrent_user\b/i);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /sd_taak_beurt_statussen/);
  assert.match(sql, /sd_prijswijzigingen/);

  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'app.css'), 'utf8');
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css), false, 'Geen losse hex-kleurcodes in public/css/app.css');
});
