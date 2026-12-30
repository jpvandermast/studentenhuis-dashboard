'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

function mockResp(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() { return JSON.stringify(data); },
    async json() { return data; }
  };
}

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; }
  };
}

test('C4/H5: verjaardagsmelding om 10:00 gaat naar 10 actieve huisgenoten (jarig niet) en niet dubbel', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origCron = process.env.CRON_SECRET;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  process.env.CRON_SECRET = 'test-cron-secret';

  delete require.cache[require.resolve('../api/notifications/cron')];
  const cronHandler = require('../api/notifications/cron');

  const huisgenoten = [
    { id: 'hg-1', naam: 'Eline', actief: true, verjaardag_dag: 29, verjaardag_maand: 2 }, // schrikkeljarig -> 28 feb in 2026
    { id: 'hg-2', naam: 'Annabel', actief: true, verjaardag_dag: 12, verjaardag_maand: 5 },
    { id: 'hg-3', naam: 'Aimee', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-4', naam: 'Josse', actief: true, verjaardag_dag: 1, verjaardag_maand: 8 },
    { id: 'hg-5', naam: 'Laurens', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-6', naam: 'Lars', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-7', naam: 'Melchior', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-8', naam: 'Jesse', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-9', naam: 'Bastiaan', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-10', naam: 'Sophie', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-11', naam: 'Dagmar', actief: true, verjaardag_dag: null, verjaardag_maand: null }
  ];

  const dedupKeys = new Set();

  global.fetch = async (url, opts = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/sd_rooster_config')) {
      return mockResp(200, [{
        id: 1,
        start_maandag: '2026-11-16',
        huisgenoot_volgorde: huisgenoten.map((h) => h.id),
        maandag_uur: '09:00',
        dinsdag_uur: '12:00',
        vrijdag_uur: '09:00',
        meldingen_gepauzeerd: false
      }]);
    }
    if (u.includes('/sd_huistaken')) return mockResp(200, []);
    if (u.includes('/sd_vaste_ruilen')) return mockResp(200, []);
    if (u.includes('/sd_taak_ruilen')) return mockResp(200, []);
    if (u.includes('/sd_taak_overdrachten')) return mockResp(200, []);
    if (u.includes('/sd_taak_statussen')) return mockResp(200, []);
    // Ronde 08: situatie van vóór de migratie, de cron valt terug op sd_taak_statussen
    if (u.includes('/sd_taak_beurt_statussen')) return mockResp(404, { code: 'PGRST205', message: "Could not find the table 'public.sd_taak_beurt_statussen'" });
    if (u.includes('/sd_instellingen')) return mockResp(200, []);
    if (u.includes('/sd_huisgenoten?actief=eq.true')) return mockResp(200, huisgenoten);
    if (u.includes('/sd_huisgenoten?id=eq.')) {
      const m = /id=eq\.([^&]+)/.exec(u);
      const found = huisgenoten.find((h) => h.id === (m && m[1]));
      return mockResp(200, found ? [found] : []);
    }
    if (u.includes('/sd_activiteiten')) return mockResp(200, []);
    if (u.includes('/sd_activiteit_genodigden')) return mockResp(200, []);
    if (u.includes('/sd_activiteit_aanwezigheid')) return mockResp(200, []);
    if (u.includes('/sd_datumprikkers')) return mockResp(200, []);
    if (u.includes('/sd_datumprikker_genodigden')) return mockResp(200, []);
    if (u.includes('/sd_datumprikker_antwoorden')) return mockResp(200, []);
    if (u.includes('/sd_agenda_melding_logs') && (!opts.method || opts.method === 'GET')) {
      const m = /dedup_key=eq\.([^&]+)/.exec(u);
      const key = m ? m[1] : '';
      return mockResp(200, dedupKeys.has(key) ? [{ id: 'log-1' }] : []);
    }
    if (u.includes('/sd_agenda_melding_logs') && opts.method === 'POST') {
      const b = JSON.parse(opts.body);
      if (b.dedup_key) dedupKeys.add(b.dedup_key);
      return mockResp(201, {});
    }
    if (u.includes('/sd_push_abonnementen')) return mockResp(200, []);
    if (u.includes('/sd_huisgenoot_accounts')) return mockResp(200, []);
    throw new Error('Onverwachte fetch: ' + u);
  };

  try {
    // 1. Dry run om 10:05 Amsterdam op 28 februari 2026 (Eline is jarig op 29 feb)
    const resDry = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: true, date: '2026-02-28T10:05:00+01:00' }
    }, resDry);

    assert.equal(resDry.statusCode, 200);
    const bdayDry = resDry.body.dispatched.filter((d) => d.soort === 'verjaardag');
    assert.equal(bdayDry.length, 10);
    assert.equal(bdayDry.some((d) => d.huisgenootId === 'hg-1'), false); // jarige zelf niet
    assert.equal(bdayDry[0].titel, 'Vandaag is Eline jarig');

    // 2. Vóór 10:00 (09:30) wordt nog geen verjaardag verstuurd
    const resEarly = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: true, date: '2026-02-28T09:30:00+01:00' }
    }, resEarly);
    assert.equal(resEarly.body.dispatched.filter((d) => d.soort === 'verjaardag').length, 0);

    // 3. Echte run zonder kanalen (logs met dedupKey, stuurt niets omdat geen push/mail) en tweede run -> skipped_duplicate
    const resRun1 = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: false, date: '2026-02-28T10:05:00+01:00' }
    }, resRun1);
    const run1 = resRun1.body.dispatched.filter((d) => d.soort === 'verjaardag');
    assert.equal(run1.length, 10);
    assert.equal(run1.every((d) => d.status === 'no_channel'), true);

    const resRun2 = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: false, date: '2026-02-28T10:15:00+01:00' }
    }, resRun2);
    const run2 = resRun2.body.dispatched.filter((d) => d.soort === 'verjaardag');
    assert.equal(run2.length, 10);
    assert.equal(run2.every((d) => d.status === 'skipped_duplicate'), true);
  } finally {
    global.fetch = origFetch;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
    process.env.CRON_SECRET = origCron;
  }
});

test('D3/H5: eetpoll_nieuw meldt alle actieve huisgenoten behalve maker, leest uit DB en respecteert pauze', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  delete require.cache[require.resolve('../api/notifications/event')];
  const eventHandler = require('../api/notifications/event');

  let paused = false;

  global.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/sd_rooster_config')) return mockResp(200, [{ id: 1, meldingen_gepauzeerd: paused, pauze_tot: null }]);
    if (u.includes('/sd_huisgenoten?select=id,naam')) {
      return mockResp(200, [
        { id: 'hg-1', naam: 'Josse' },
        { id: 'hg-2', naam: 'Aimee' },
        { id: 'hg-3', naam: 'Lars' }
      ]);
    }
    if (u.includes('/sd_huisgenoten?actief=eq.true&select=id,naam')) {
      return mockResp(200, [
        { id: 'hg-1', naam: 'Josse' },
        { id: 'hg-2', naam: 'Aimee' }
      ]);
    }
    if (u.includes('/sd_huisgenoten?id=eq.hg-2')) {
      return mockResp(200, [{ id: 'hg-2', naam: 'Aimee', actief: true }]);
    }
    if (u.includes('/sd_eetpolls?id=eq.poll-1')) {
      return mockResp(200, [{ id: 'poll-1', datum: '2026-12-14', wat: 'Pasta pesto', maker_id: 'hg-1' }]);
    }
    if (u.includes('/sd_eetpolls?id=eq.')) {
      return mockResp(200, []);
    }
    if (u.includes('/sd_agenda_melding_logs')) return mockResp(200, []);
    throw new Error('Onverwachte fetch: ' + u);
  };

  try {
    const res1 = mockRes();
    await eventHandler({
      method: 'POST',
      body: { event: 'eetpoll_nieuw', eetpoll_id: 'poll-1', dry_run: true }
    }, res1);
    assert.equal(res1.statusCode, 200);
    assert.equal(res1.body.results.length, 1); // hg-1 (maker) overgeslagen, alleen hg-2
    assert.equal(res1.body.results[0].huisgenootId, 'hg-2');
    assert.match(res1.body.results[0].bericht, /Pasta pesto/);

    // Onbekende poll -> 404
    const res404 = mockRes();
    await eventHandler({
      method: 'POST',
      body: { event: 'eetpoll_nieuw', eetpoll_id: 'onbekend', dry_run: true }
    }, res404);
    assert.equal(res404.statusCode, 404);

    // Pauze actief -> paused: true
    paused = true;
    const resPaused = mockRes();
    await eventHandler({
      method: 'POST',
      body: { event: 'eetpoll_nieuw', eetpoll_id: 'poll-1', dry_run: true }
    }, resPaused);
    assert.equal(resPaused.statusCode, 200);
    assert.equal(resPaused.body.paused, true);
  } finally {
    global.fetch = origFetch;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
  }
});
