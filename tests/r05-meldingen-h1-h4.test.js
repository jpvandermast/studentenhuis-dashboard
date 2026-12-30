'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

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

function createHouseFixture() {
  const taken = [
    { id: 't1', slug: 'keuken-1', naam: 'keuken 1', volgorde: 0, is_vrij: false, is_checker: false, is_vuilnis: false },
    { id: 't2', slug: 'keuken-2', naam: 'keuken 2', volgorde: 1, is_vrij: false, is_checker: false, is_vuilnis: false },
    { id: 't3', slug: 'vrij-1', naam: 'VRIJ', volgorde: 2, is_vrij: true, is_checker: false, is_vuilnis: false },
    { id: 't4', slug: 'woonkamer', naam: 'woonkamer', volgorde: 3, is_vrij: false, is_checker: false, is_vuilnis: false },
    { id: 't5', slug: 'wc', naam: 'WC', volgorde: 4, is_vrij: false, is_checker: false, is_vuilnis: false },
    { id: 't6', slug: 'vrij-2', naam: 'VRIJ', volgorde: 5, is_vrij: true, is_checker: false, is_vuilnis: false },
    { id: 't7', slug: 'badkamer', naam: 'badkamer', volgorde: 6, is_vrij: false, is_checker: false, is_vuilnis: false },
    { id: 't8', slug: 'gangen', naam: 'gangen', volgorde: 7, is_vrij: false, is_checker: false, is_vuilnis: false },
    { id: 't9', slug: 'vrij-3', naam: 'VRIJ', volgorde: 8, is_vrij: true, is_checker: false, is_vuilnis: false },
    { id: 't10', slug: 'vuilnis', naam: 'vuilnis', volgorde: 9, is_vrij: false, is_checker: false, is_vuilnis: true },
    { id: 't11', slug: 'checker', naam: 'checker', volgorde: 10, is_vrij: false, is_checker: true, is_vuilnis: false }
  ];
  const huisgenoten = [
    { id: 'hg-1', naam: 'Eline', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-2', naam: 'Annabel', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-3', naam: 'Aimee', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-4', naam: 'Josse', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-5', naam: 'Laurens', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-6', naam: 'Lars', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-7', naam: 'Melchior', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-8', naam: 'Jesse', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-9', naam: 'Bastiaan', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-10', naam: 'Sophie', actief: true, verjaardag_dag: null, verjaardag_maand: null },
    { id: 'hg-11', naam: 'Dagmar', actief: true, verjaardag_dag: null, verjaardag_maand: null }
  ];
  return { taken, huisgenoten };
}

test('H1: cron.js met dry_run en gesimuleerde datums (ma 09:00, di 12:00, vr 09:00, geen dubbele, pauze)', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origCron = process.env.CRON_SECRET;
  const origVapidPub = process.env.VAPID_PUBLIC_KEY;
  const origVapidPriv = process.env.VAPID_PRIVATE_KEY;
  const origFetch = global.fetch;

  const wpMod = await import('web-push');
  const webpush = wpMod.default || wpMod;
  const testVapid = webpush.generateVAPIDKeys();
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  process.env.CRON_SECRET = 'test-cron-secret';
  process.env.VAPID_PUBLIC_KEY = testVapid.publicKey;
  process.env.VAPID_PRIVATE_KEY = testVapid.privateKey;

  delete require.cache[require.resolve('../api/notifications/cron')];
  const cronHandler = require('../api/notifications/cron');

  const { taken, huisgenoten } = createHouseFixture();
  const dedupKeys = new Set();
  let statussen = [];
  let paused = false;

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
        meldingen_gepauzeerd: paused,
        pauze_tot: null
      }]);
    }
    if (u.includes('/sd_huistaken')) return mockResp(200, taken);
    if (u.includes('/sd_vaste_ruilen')) return mockResp(200, []);
    if (u.includes('/sd_taak_ruilen')) return mockResp(200, []);
    if (u.includes('/sd_taak_overdrachten')) return mockResp(200, []);
    if (u.includes('/sd_taak_statussen')) return mockResp(200, statussen);
    // Ronde 08: situatie van vóór de migratie, de cron valt terug op sd_taak_statussen
    if (u.includes('/sd_taak_beurt_statussen')) return mockResp(404, { code: 'PGRST205', message: "Could not find the table 'public.sd_taak_beurt_statussen'" });
    if (u.includes('/sd_instellingen')) return mockResp(200, []);
    if (u.includes('/sd_huisgenoten?actief=eq.true')) return mockResp(200, huisgenoten);
    if (u.includes('/sd_activiteiten')) return mockResp(200, []);
    if (u.includes('/sd_activiteit_genodigden')) return mockResp(200, []);
    if (u.includes('/sd_activiteit_aanwezigheid')) return mockResp(200, []);
    if (u.includes('/sd_datumprikkers')) return mockResp(200, []);
    if (u.includes('/sd_datumprikker_genodigden')) return mockResp(200, []);
    if (u.includes('/sd_datumprikker_antwoorden')) return mockResp(200, []);
    if (u.includes('/sd_melding_logs') && (!opts.method || opts.method === 'GET')) {
      const m = /dedup_key=eq\.([^&]+)/.exec(u);
      const key = m ? m[1] : '';
      return mockResp(200, dedupKeys.has(key) ? [{ id: 'log-1' }] : []);
    }
    if (u.includes('/sd_melding_logs') && opts.method === 'POST') {
      const b = JSON.parse(opts.body);
      if (b.dedup_key) dedupKeys.add(b.dedup_key);
      return mockResp(201, {});
    }
    if (u.includes('/sd_push_abonnementen')) return mockResp(200, []);
    throw new Error('Onverwachte fetch: ' + u);
  };

  try {
    // 1a. Maandag vóór 09:00 -> 0 meldingen
    const resMonEarly = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: true, date: '2026-12-14T08:55:00+01:00' }
    }, resMonEarly);
    assert.equal(resMonEarly.statusCode, 200);
    assert.equal(resMonEarly.body.dispatched.filter((d) => d.soort === 'maandag').length, 0);

    // 1b. Maandag 09:05 -> exact 8 taken (3x VRIJ overgeslagen)
    const resMon = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: true, date: '2026-12-14T09:05:00+01:00' }
    }, resMon);
    assert.equal(resMon.statusCode, 200);
    const monMsgs = resMon.body.dispatched.filter((d) => d.soort === 'maandag');
    assert.equal(monMsgs.length, 8);
    assert.equal(monMsgs.every((d) => d.status === 'dry_run' && d.titel.startsWith('Huistaak vandaag: ')), true);
    assert.equal(monMsgs.some((d) => d.taak === 'VRIJ'), false);

    // 2a. Dinsdag 11:55 -> 0 herinneringen (tijd staat op 12:00)
    const resTueEarly = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: true, date: '2026-12-15T11:55:00+01:00' }
    }, resTueEarly);
    assert.equal(resTueEarly.body.dispatched.filter((d) => d.soort === 'dinsdag_herinnering').length, 0);

    // 2b. Dinsdag 12:05 -> alleen openstaande taken (gedaan, vrijgesteld, gedaan_door_ander en VRIJ overgeslagen)
    statussen = [
      { huisgenoot_id: monMsgs[0].huisgenootId, status: 'gedaan' },
      { huisgenoot_id: monMsgs[1].huisgenootId, status: 'vrijgesteld' },
      { huisgenoot_id: monMsgs[2].huisgenootId, status: 'gedaan_door_ander' },
      { huisgenoot_id: monMsgs[3].huisgenootId, status: 'open' }
    ];
    const resTue = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: true, date: '2026-12-15T12:05:00+01:00' }
    }, resTue);
    const tueMsgs = resTue.body.dispatched.filter((d) => d.soort === 'dinsdag_herinnering');
    assert.equal(tueMsgs.length, 5);
    assert.equal(tueMsgs.some((d) => d.huisgenootId === monMsgs[0].huisgenootId), false);
    assert.equal(tueMsgs.some((d) => d.huisgenootId === monMsgs[1].huisgenootId), false);
    assert.equal(tueMsgs.some((d) => d.huisgenootId === monMsgs[2].huisgenootId), false);
    assert.equal(tueMsgs.some((d) => d.huisgenootId === monMsgs[3].huisgenootId), true);

    // 3. Vrijdag 09:05 -> alleen de vuilnispersoon; indien vrijgesteld -> 0
    statussen = [];
    const resFri = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: true, date: '2026-12-18T09:05:00+01:00' }
    }, resFri);
    const friMsgs = resFri.body.dispatched.filter((d) => d.soort === 'vrijdag_vuilnis');
    assert.equal(friMsgs.length, 1);
    assert.equal(friMsgs[0].titel, 'Vuilnis op vrijdag');

    statussen = [{ huisgenoot_id: friMsgs[0].huisgenootId, status: 'vrijgesteld' }];
    const resFriExempt = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: true, date: '2026-12-18T09:05:00+01:00' }
    }, resFriExempt);
    assert.equal(resFriExempt.body.dispatched.filter((d) => d.soort === 'vrijdag_vuilnis').length, 0);

    // 4. Tweede run geeft geen dubbele meldingen (gemockte log-tabel zonder abonnementen = 0 echte push)
    statussen = [];
    const resRun1 = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: false, date: '2026-12-14T09:05:00+01:00' }
    }, resRun1);
    const r1 = resRun1.body.dispatched.filter((d) => d.soort === 'maandag');
    assert.equal(r1.length, 8);
    assert.equal(r1.every((d) => d.status === 'no_subscription'), true);

    const resRun2 = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: false, date: '2026-12-14T09:10:00+01:00' }
    }, resRun2);
    const r2 = resRun2.body.dispatched.filter((d) => d.soort === 'maandag');
    assert.equal(r2.length, 8);
    assert.equal(r2.every((d) => d.status === 'skipped_duplicate'), true);

    // 5. Pauze aan -> stopt direct zonder meldingen
    paused = true;
    const resPaused = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: true, date: '2026-12-14T09:05:00+01:00' }
    }, resPaused);
    assert.equal(resPaused.body.paused, true);
    assert.equal(resPaused.body.dispatched, undefined);
  } finally {
    global.fetch = origFetch;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
    process.env.CRON_SECRET = origCron;
    if (origVapidPub === undefined) delete process.env.VAPID_PUBLIC_KEY;
    else process.env.VAPID_PUBLIC_KEY = origVapidPub;
    if (origVapidPriv === undefined) delete process.env.VAPID_PRIVATE_KEY;
    else process.env.VAPID_PRIVATE_KEY = origVapidPriv;
  }
});

test('H4: helpers en web-push gebruiken per-soort TTL en urgentie zonder netwerkverkeer', async () => {
  const { sendPushToHousemate } = require('../api/_push-helper');
  const { sendAgendaNotification } = require('../api/_notify-channel');
  const r05Logica = require('../public/js/r05-logica');

  const dryTask = await sendPushToHousemate({
    huisgenootId: 'hg-1',
    soort: 'dinsdag_herinnering',
    dedupKey: 'k1',
    titel: 'Herinnering',
    bericht: 'Test',
    dryRun: true
  });
  assert.equal(dryTask.ttl, 172800);
  assert.equal(dryTask.urgency, 'high');

  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  global.fetch = async () => mockResp(200, [{ id: 'hg-1', naam: 'Josse', actief: true }]);

  try {
    const dryAgenda = await sendAgendaNotification({
      huisgenootId: 'hg-1',
      soort: 'eetpoll_nieuw',
      dedupKey: 'k2',
      titel: 'Samen eten',
      bericht: 'Test',
      dryRun: true
    });
    assert.equal(dryAgenda.ttl, 43200);
    assert.equal(dryAgenda.urgency, 'normal');
  } finally {
    global.fetch = origFetch;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
  }

  // Controleer dat de echte web-push 4.x bibliotheek TTL en Urgency als HTTP-headers opbouwt
  const wpMod = await import('web-push');
  const webpush = wpMod.default || wpMod;
  const vapid = webpush.generateVAPIDKeys();
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const p256dh = ecdh.getPublicKey('base64url');
  const authSecret = crypto.randomBytes(16).toString('base64url');
  const details = webpush.generateRequestDetails(
    {
      endpoint: 'https://fcm.googleapis.com/fcm/send/mock-endpoint',
      keys: {
        p256dh,
        auth: authSecret
      }
    },
    JSON.stringify({ title: 'Test', body: 'Test' }),
    {
      vapidDetails: { subject: 'mailto:huizesimba2@gmail.com', publicKey: vapid.publicKey, privateKey: vapid.privateKey },
      ...r05Logica.getPushOptionsForSoort('ruilverzoek')
    }
  );
  assert.equal(Number(details.headers.TTL), 259200);
  assert.equal(details.headers.Urgency, 'high');

  // Controleer dat beide helpers pushOptions meegeven aan sendNotification
  const pushHelperSrc = fs.readFileSync(path.join(__dirname, '..', 'api', '_push-helper.js'), 'utf8');
  const notifySrc = fs.readFileSync(path.join(__dirname, '..', 'api', '_notify-channel.js'), 'utf8');
  assert.match(pushHelperSrc, /getPushOptionsForSoort\(soort\)/);
  assert.match(pushHelperSrc, /sendNotification\([\s\S]*?pushOptions\s*\)/);
  assert.match(notifySrc, /getPushOptionsForSoort\(soort\)/);
  assert.match(notifySrc, /sendNotification\([\s\S]*?pushOptions\s*\)/);
});
