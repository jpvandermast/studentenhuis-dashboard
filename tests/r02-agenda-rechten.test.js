'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const r01Logic = require('../public/js/activiteit-kosten');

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

test('E3/E8: alleen maker of admin mag activiteit wijzigen of verwijderen; iPad alleen admin', () => {
  const actVanJosse = { id: 'a1', gemaakt_door_id: 'hg-josse' };
  const actVanAdmin = { id: 'a2', gemaakt_door_id: null };

  // Maker op mobiel -> toegestaan
  assert.equal(r01Logic.canEditOrDeleteActivity(actVanJosse, { huisgenootId: 'hg-josse', isAdmin: false, mode: 'mobiel' }), true);
  // Andere huisgenoot op mobiel -> geweigerd
  assert.equal(r01Logic.canEditOrDeleteActivity(actVanJosse, { huisgenootId: 'hg-lars', isAdmin: false, mode: 'mobiel' }), false);
  // Niet ingelogd -> geweigerd
  assert.equal(r01Logic.canEditOrDeleteActivity(actVanJosse, { huisgenootId: null, isAdmin: false, mode: 'mobiel' }), false);
  // Admin op mobiel -> toegestaan op elke activiteit
  assert.equal(r01Logic.canEditOrDeleteActivity(actVanJosse, { huisgenootId: null, isAdmin: true, mode: 'mobiel' }), true);
  assert.equal(r01Logic.canEditOrDeleteActivity(actVanAdmin, { huisgenootId: null, isAdmin: true, mode: 'mobiel' }), true);
  // Huisgenoot mag oude admin-activiteit zonder maker niet bewerken
  assert.equal(r01Logic.canEditOrDeleteActivity(actVanAdmin, { huisgenootId: 'hg-josse', isAdmin: false, mode: 'mobiel' }), false);
  // Op iPad: zonder admin-login niet wijzigen/verwijderen, mét admin-login wel
  assert.equal(r01Logic.canEditOrDeleteActivity(actVanJosse, { huisgenootId: 'hg-josse', isAdmin: false, mode: 'ipad' }), false);
  assert.equal(r01Logic.canEditOrDeleteActivity(actVanJosse, { huisgenootId: null, isAdmin: true, mode: 'ipad' }), true);
});

test('E3/E8: SQL-migratie bevat exacte fouttekst "Alleen de maker of de admin mag dit." en 80-teken-grens', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migration_r02.sql'), 'utf8');
  assert.ok(sql.includes("RAISE EXCEPTION 'Alleen de maker of de admin mag dit.';"));
  assert.ok(sql.includes('char_length(v_clean_titel) > 80'));
  assert.ok(sql.includes('sd_save_activiteit'));
  assert.ok(sql.includes('sd_delete_activiteit'));
  assert.ok(sql.includes('sd_ipad_create_activiteit'));
});

test('E4: event-route slaat maker en niet-uitgenodigden over bij activiteit_nieuw', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  delete require.cache[require.resolve('../api/notifications/event')];
  const handler = require('../api/notifications/event');

  global.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/sd_rooster_config')) return mockResp(200, [{ id: 1, meldingen_gepauzeerd: false }]);
    if (u.includes('/sd_huisgenoten?select=id,naam')) {
      return mockResp(200, [
        { id: 'hg-maker', naam: 'Josse' },
        { id: 'hg-2', naam: 'Lars' },
        { id: 'hg-3', naam: 'Jesse' }
      ]);
    }
    if (u.includes('/sd_huisgenoten?id=eq.hg-2')) return mockResp(200, [{ id: 'hg-2', naam: 'Lars', actief: true }]);
    if (u.includes('/sd_activiteiten?id=eq.act-2')) {
      return mockResp(200, [{ id: 'act-2', titel: 'Bierproeverij', datum: '2026-12-15', datum_gewijzigd_op: null, gemaakt_door_id: 'hg-maker' }]);
    }
    if (u.includes('/sd_activiteit_genodigden')) {
      return mockResp(200, [{ huisgenoot_id: 'hg-maker' }, { huisgenoot_id: 'hg-2' }]);
    }
    if (u.includes('/sd_agenda_melding_logs')) return mockResp(200, []);
    throw new Error('Onverwachte fetch: ' + u);
  };

  try {
    const res = mockRes();
    await handler({
      method: 'POST',
      body: {
        event: 'activiteit_nieuw',
        activiteit_id: 'act-2',
        genodigden: ['hg-maker', 'hg-2', 'hg-3'],
        dry_run: true
      }
    }, res);
    assert.equal(res.statusCode, 200);
    // Alleen hg-2 krijgt melding; hg-maker (maker) en hg-3 (niet uitgenodigd) worden overgeslagen
    assert.equal(res.body.results.length, 1);
    assert.match(res.body.results[0].bericht, /Bierproeverij/);
  } finally {
    global.fetch = origFetch;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
  }
});

test('F1: e-mailvalidatie accepteert leeg en geldig adres, weigert ongeldig adres', () => {
  assert.equal(r01Logic.isValidEmailAddress(''), true);
  assert.equal(r01Logic.isValidEmailAddress('   '), true);
  assert.equal(r01Logic.isValidEmailAddress('lars@example.com'), true);
  assert.equal(r01Logic.isValidEmailAddress('geen-apenstaartje'), false);
  assert.equal(r01Logic.isValidEmailAddress('foo@bar'), false);
});

test('G1/G2: .env.example heeft leeg MAIL_TO en grep sophie raakt alleen rooster/vaste ruil', () => {
  const envEx = fs.readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8');
  assert.ok(/^MAIL_TO=\s*$/m.test(envEx));

  const monthlyClose = fs.readFileSync(path.join(__dirname, '..', 'api', 'monthly-close.js'), 'utf8');
  assert.equal(/sophie/i.test(monthlyClose), false);
});
