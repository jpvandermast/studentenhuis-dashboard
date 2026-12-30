'use strict';

// Meldingstijden (Josse, 10 dec 2026):
// - de 7-dagenherinnering voor huisactiviteiten is vervallen;
// - verjaardagen blijven vanaf 10:00;
// - "datumprikker sluit morgen" gaat vanaf 17:00 (niet meer 10:00).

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

const huisgenoten = [
  { id: 'hg-1', naam: 'Eline', actief: true, verjaardag_dag: 16, verjaardag_maand: 12 },
  { id: 'hg-2', naam: 'Josse', actief: true, verjaardag_dag: null, verjaardag_maand: null },
  { id: 'hg-3', naam: 'Lars', actief: true, verjaardag_dag: null, verjaardag_maand: null }
];

test('meldingstijden: geen activiteitherinnering, verjaardag vanaf 10:00, datumprikker vanaf 17:00', async () => {
  const orig = {
    key: process.env.SUPABASE_SERVICE_ROLE_KEY,
    cron: process.env.CRON_SECRET,
    fetch: global.fetch
  };
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  process.env.CRON_SECRET = 'test-cron-secret';

  delete require.cache[require.resolve('../api/notifications/cron')];
  const cronHandler = require('../api/notifications/cron');

  global.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/sd_rooster_config')) {
      return mockResp(200, [{
        id: 1,
        start_maandag: '2026-11-16',
        huisgenoot_volgorde: huisgenoten.map((h) => h.id),
        maandag_uur: '17:00',
        dinsdag_uur: '17:00',
        vrijdag_uur: '17:00',
        meldingen_gepauzeerd: false,
        pauze_tot: null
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
      const id = /id=eq\.([^&]+)/.exec(u)[1];
      return mockResp(200, huisgenoten.filter((h) => h.id === id));
    }
    // Een activiteit waarvoor iedereen al 10 dagen geleden is uitgenodigd zonder te reageren:
    // vroeger gaf dit een 7-dagenherinnering, nu niet meer.
    if (u.includes('/sd_activiteiten')) {
      return mockResp(200, [{ id: 'act-1', titel: 'Huisavond', datum: '2026-12-30', created_at: '2026-12-06T10:00:00Z' }]);
    }
    if (u.includes('/sd_activiteit_genodigden')) return mockResp(200, []);
    if (u.includes('/sd_activiteit_aanwezigheid')) return mockResp(200, []);
    if (u.includes('/sd_datumprikkers')) {
      return mockResp(200, [{ id: 'pr-1', titel: 'Kerstdiner', status: 'open', deadline: '2026-12-17' }]);
    }
    if (u.includes('/sd_datumprikker_genodigden')) return mockResp(200, []);
    if (u.includes('/sd_datumprikker_antwoorden')) {
      return mockResp(200, [{ prikker_id: 'pr-1', huisgenoot_id: 'hg-3' }]);
    }
    throw new Error('Onverwachte fetch: ' + u);
  };

  async function run(date) {
    const res = mockRes();
    await cronHandler({
      method: 'POST',
      headers: { authorization: 'Bearer test-cron-secret' },
      query: {},
      body: { dry_run: true, date }
    }, res);
    assert.equal(res.statusCode, 200);
    const soorten = (s) => res.body.dispatched.filter((d) => d.soort === s);
    return {
      prikker: soorten('prikker_herinnering_deadline'),
      verjaardag: soorten('verjaardag'),
      activiteit: soorten('activiteit_herinnering_7d')
    };
  }

  try {
    // Woensdag 16 dec 09:55: nog niets
    const vroeg = await run('2026-12-16T09:55:00+01:00');
    assert.equal(vroeg.verjaardag.length, 0);
    assert.equal(vroeg.prikker.length, 0);

    // 10:05: verjaardag van Eline naar de 2 anderen, nog geen datumprikker, geen activiteitherinnering
    const ochtend = await run('2026-12-16T10:05:00+01:00');
    assert.equal(ochtend.verjaardag.length, 2);
    assert.equal(ochtend.verjaardag.some((d) => d.naam === 'Eline'), false);
    assert.equal(ochtend.prikker.length, 0);
    assert.equal(ochtend.activiteit.length, 0);

    // 16:55: nog steeds geen datumprikker
    const middag = await run('2026-12-16T16:55:00+01:00');
    assert.equal(middag.prikker.length, 0);

    // 17:05: datumprikker sluit morgen -> alleen wie nog niet stemde (Lars wel gestemd)
    const avond = await run('2026-12-16T17:05:00+01:00');
    assert.equal(avond.prikker.length, 2);
    assert.equal(avond.prikker.some((d) => d.naam === 'Lars'), false);
    assert.equal(avond.prikker.every((d) => d.status === 'dry_run'), true);
    assert.equal(avond.activiteit.length, 0);
  } finally {
    global.fetch = orig.fetch;
    if (orig.key === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = orig.key;
    if (orig.cron === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = orig.cron;
  }
});

// Eis veranderd op 23 dec 2026 (akkoord Josse): de maandafsluiting staat nu aan.
test('vercel.json: precies de twee meldingen-crons en de maandafsluiting', () => {
  const cfg = require('../vercel.json');
  assert.deepEqual(cfg.crons, [
    { path: '/api/notifications/cron', schedule: '0 9 * * *' },
    { path: '/api/notifications/cron', schedule: '0 16 * * *' },
    { path: '/api/monthly-close', schedule: '0 1 1 * *' }
  ]);
});
