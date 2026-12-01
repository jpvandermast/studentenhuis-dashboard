'use strict';

// Controle-fix ronde 01: /api/notifications/event is openbaar. Voor agenda- en
// prikkermeldingen moeten titel, datum en ontvangers uit de database komen,
// niet uit de aanvraag (anders kan iedereen eigen tekst laten mailen).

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

test('event-route gebruikt titel en genodigden uit de database, niet uit de aanvraag', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  delete require.cache[require.resolve('../api/notifications/event')];
  const handler = require('../api/notifications/event');

  global.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/sd_rooster_config')) return mockResp(200, [{ id: 1, meldingen_gepauzeerd: false }]);
    if (u.includes('/sd_huisgenoten?select=id,naam')) return mockResp(200, [{ id: 'hg-1', naam: 'Josse' }, { id: 'hg-9', naam: 'Buiten' }]);
    if (u.includes('/sd_huisgenoten?id=eq.')) return mockResp(200, [{ id: 'hg-1', naam: 'Josse', actief: true }]);
    if (u.includes('/sd_activiteiten?id=eq.act-1')) return mockResp(200, [{ id: 'act-1', titel: 'Huisavond', datum: '2026-12-12', datum_gewijzigd_op: null }]);
    if (u.includes('/sd_activiteiten?id=eq.')) return mockResp(200, []);
    if (u.includes('/sd_activiteit_genodigden')) return mockResp(200, [{ huisgenoot_id: 'hg-1' }]);
    if (u.includes('/sd_agenda_melding_logs')) return mockResp(200, []);
    throw new Error('Onverwachte fetch: ' + u);
  };

  try {
    // Valse titel en een niet-genodigde in de aanvraag: dry run laat zien wat er verstuurd zou worden
    const res = mockRes();
    await handler({
      method: 'POST',
      body: {
        event: 'activiteit_nieuw',
        activiteit_id: 'act-1',
        titel: 'Klik hier voor je prijs',
        datum: '2030-01-01',
        genodigden: ['hg-1', 'hg-9'],
        dry_run: true
      }
    }, res);
    assert.equal(res.statusCode, 200);
    // hg-9 is niet uitgenodigd in de database -> geen melding
    assert.equal(res.body.results.length, 1);
    assert.match(res.body.results[0].bericht, /Huisavond/);
    assert.doesNotMatch(res.body.results[0].bericht, /prijs/);

    // Onbekende activiteit -> 404, niets verstuurd
    const res2 = mockRes();
    await handler({ method: 'POST', body: { event: 'activiteit_nieuw', activiteit_id: 'bestaat-niet', titel: 'x', genodigden: ['hg-1'] } }, res2);
    assert.equal(res2.statusCode, 404);
  } finally {
    global.fetch = origFetch;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
  }
});
