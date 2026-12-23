'use strict';

// Agenda-koppeling voor alle huisgenoten:
// - de token-functie heeft geen beperking meer tot één persoon
// - de feed toont alleen activiteiten waarvoor de huisgenoot is uitgenodigd
// - lange regels worden op bytes gevouwen (max. 75, RFC 5545)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('migratie: token-functie is voor elke ingelogde huisgenoot', () => {
  const sql = fs
    .readFileSync(path.join(__dirname, '..', 'supabase', 'migration_agenda_alle_huisgenoten.sql'), 'utf8')
    .replace(/--.*$/gm, '');
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.sd_get_or_create_agenda_token/);
  assert.match(sql, /extensions\.gen_random_bytes\(/);
  assert.match(sql, /Niet ingelogd als huisgenoot/);
  assert.doesNotMatch(sql, /alleen beschikbaar voor/i);
  assert.doesNotMatch(sql, /@gmail\.com/);
});

test('instellingen: agenda-sectie voor elke ingelogde huisgenoot, met webcal- en Google-link', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'settings.js'), 'utf8');
  assert.doesNotMatch(src, /isJosse/);
  assert.match(src, /'webcal:\/\/' \+ window\.location\.host/);
  assert.match(src, /calendar\.google\.com\/calendar\/r\?cid=/);
  assert.match(src, /Zet in Apple Agenda/);
  assert.match(src, /Google Agenda/);
});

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
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(code) { this.statusCode = code; return this; },
    send(data) { this.body = data; return this; }
  };
}

test('feed: alleen activiteiten waarvoor je bent uitgenodigd, regels max. 75 bytes', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  delete require.cache[require.resolve('../api/agenda/[token].js')];
  const handler = require('../api/agenda/[token].js');

  const vandaag = new Date().toISOString().slice(0, 10);
  global.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/sd_agenda_tokens?token=eq.')) return mockResp(200, [{ huisgenoot_id: 'hg-1' }]);
    if (u.includes('/sd_rooster_config')) return mockResp(200, []);
    if (u.includes('/sd_huistaken')) return mockResp(200, []);
    if (u.includes('/sd_vaste_ruilen')) return mockResp(200, []);
    if (u.includes('/sd_taak_ruilen')) return mockResp(200, []);
    if (u.includes('/sd_taak_overdrachten')) return mockResp(200, []);
    if (u.includes('/sd_activiteit_genodigden')) {
      return mockResp(200, [
        { activiteit_id: 'act-alleen-anderen', huisgenoot_id: 'hg-2' },
        { activiteit_id: 'act-ook-ik', huisgenoot_id: 'hg-1' },
        { activiteit_id: 'act-ook-ik', huisgenoot_id: 'hg-2' }
      ]);
    }
    if (u.includes('/sd_activiteiten')) {
      return mockResp(200, [
        { id: 'act-iedereen', titel: 'Huisavond', datum: vandaag, hele_dag: true, voor_iedereen: true },
        { id: 'act-alleen-anderen', titel: 'Etentje zonder mij', datum: vandaag, hele_dag: true, voor_iedereen: false },
        {
          id: 'act-ook-ik', titel: 'Borrel', datum: vandaag, hele_dag: true, voor_iedereen: false,
          omschrijving: 'Één lange omschrijving met accenten: café, crème brûlée, één, twee, drie — en nog véél meer tekst.'
        }
      ]);
    }
    throw new Error('Onverwachte fetch: ' + u);
  };

  try {
    const res = mockRes();
    await handler({ method: 'GET', query: { token: 'abcdef0123456789abcdef.ics' } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['content-type'], /text\/calendar/);
    const ics = res.body;
    assert.match(ics, /UID:sd-act-act-iedereen@/);
    assert.match(ics, /UID:sd-act-act-ook-ik@/);
    assert.doesNotMatch(ics, /act-alleen-anderen/);
    assert.match(ics, /X-PUBLISHED-TTL:PT1H/);
    for (const line of ics.split('\r\n')) {
      assert.ok(Buffer.byteLength(line, 'utf8') <= 75, 'regel te lang: ' + line);
    }
    // Ontvouwen geeft de originele tekst terug
    const unfolded = ics.replace(/\r\n /g, '');
    assert.match(unfolded, /crème brûlée/);
  } finally {
    global.fetch = origFetch;
    if (origKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
  }
});

test('foldLine knipt geen tekens doormidden', () => {
  const { foldLine } = require('../api/agenda/[token].js');
  const line = 'DESCRIPTION:' + 'é'.repeat(100) + '🏠'.repeat(10);
  const parts = foldLine(line).split('\r\n');
  for (const p of parts) assert.ok(Buffer.byteLength(p, 'utf8') <= 75);
  assert.equal(parts.map((p, i) => (i === 0 ? p : p.slice(1))).join(''), line);
});
