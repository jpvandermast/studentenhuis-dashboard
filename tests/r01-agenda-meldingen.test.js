'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const r01Logic = require('../public/js/activiteit-kosten');
const { sendAgendaNotification } = require('../api/_notify-channel');

function mockFetchResponse(ok, status, data) {
  return {
    ok,
    status,
    async text() { return JSON.stringify(data); },
    async json() { return data; }
  };
}

test('D1-D3: pop-up toont alleen openstaande uitgenodigde toekomstige activiteiten, eerstvolgende eerst', () => {
  const now = new Date('2026-12-10T14:00:00+01:00');
  const activiteiten = [
    // Al begonnen vandaag (12:00 < 14:00) -> NIET tonen
    { id: 'a-started', titel: 'Lunch', datum: '2026-12-10', hele_dag: false, start_tijd: '12:00', voor_iedereen: true, genodigden: [], aanwezigheid: [] },
    // Gisteren -> NIET tonen
    { id: 'a-past', titel: 'Gisteren', datum: '2026-12-09', hele_dag: true, voor_iedereen: true, genodigden: [], aanwezigheid: [] },
    // Niet uitgenodigd -> NIET tonen
    { id: 'a-not-inv', titel: 'Kleine groep', datum: '2026-12-15', hele_dag: true, voor_iedereen: false, genodigden: ['hg-2'], aanwezigheid: [] },
    // Al beantwoord -> NIET tonen
    { id: 'a-answered', titel: 'Al geantwoord', datum: '2026-12-12', hele_dag: true, voor_iedereen: true, genodigden: ['hg-1'], aanwezigheid: [{ huisgenoot_id: 'hg-1', status: 'ja' }] },
    // Later dan a-soon -> 2e
    { id: 'a-later', titel: 'Over 5 maanden', datum: '2027-05-01', hele_dag: true, voor_iedereen: true, genodigden: [], aanwezigheid: [] },
    // Vanavond (20:00 > 14:00) -> 1e
    { id: 'a-soon', titel: 'Huisavond', datum: '2026-12-10', hele_dag: false, start_tijd: '20:00', voor_iedereen: false, genodigden: ['hg-1', 'hg-2'], aanwezigheid: [] }
  ];

  const open = r01Logic.getOpenAttendanceActivities(activiteiten, 'hg-1', now);
  assert.equal(open.length, 2);
  assert.equal(open[0].id, 'a-soon');
  assert.equal(open[1].id, 'a-later');
});

test('D6-D7: meldingen gaan nooit dubbel en slaan inactieve huisgenoten en mensen zonder kanaal netjes over', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  const loggedDedupKeys = new Set();

  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('/rest/v1/sd_agenda_melding_logs') && (!opts.method || opts.method === 'GET')) {
      const m = /dedup_key=eq\.([^&]+)/.exec(u);
      const key = m ? decodeURIComponent(m[1]) : '';
      return mockFetchResponse(true, 200, loggedDedupKeys.has(key) ? [{ id: 'log-1' }] : []);
    }
    if (u.includes('/rest/v1/sd_agenda_melding_logs') && opts.method === 'POST') {
      const b = JSON.parse(opts.body);
      if (b.dedup_key) loggedDedupKeys.add(b.dedup_key);
      return mockFetchResponse(true, 201, {});
    }
    if (u.includes('/rest/v1/sd_huisgenoten')) {
      if (u.includes('hg-inactive')) {
        return mockFetchResponse(true, 200, [{ id: 'hg-inactive', naam: 'Oud', actief: false }]);
      }
      return mockFetchResponse(true, 200, [{ id: 'hg-1', naam: 'Josse', actief: true }]);
    }
    if (u.includes('/rest/v1/sd_push_abonnementen')) {
      return mockFetchResponse(true, 200, []);
    }
    if (u.includes('/rest/v1/sd_huisgenoot_accounts')) {
      return mockFetchResponse(true, 200, []);
    }
    throw new Error('Onverwachte fetch: ' + u);
  };

  try {
    // 1. Inactieve huisgenoot wordt overgeslagen
    const rInactive = await sendAgendaNotification({
      huisgenootId: 'hg-inactive',
      soort: 'activiteit_nieuw',
      dedupKey: 'act:1:hg-inactive',
      titel: 'Test',
      bericht: 'Test'
    });
    assert.equal(rInactive.status, 'skipped_inactive');

    // 2. Actieve huisgenoot zonder push en zonder e-mail -> no_channel (geen fout)
    const rFirst = await sendAgendaNotification({
      huisgenootId: 'hg-1',
      soort: 'activiteit_nieuw',
      dedupKey: 'act:1:hg-1',
      titel: 'Nieuwe huisactiviteit: Huisavond',
      bericht: 'Ben je erbij?'
    });
    assert.equal(rFirst.status, 'no_channel');
    assert.equal(rFirst.kanaal, 'none');

    // 3. Zelfde dedupKey nogmaals -> skipped_duplicate
    const rSecond = await sendAgendaNotification({
      huisgenootId: 'hg-1',
      soort: 'activiteit_nieuw',
      dedupKey: 'act:1:hg-1',
      titel: 'Nieuwe huisactiviteit: Huisavond',
      bericht: 'Ben je erbij?'
    });
    assert.equal(rSecond.status, 'skipped_duplicate');
  } finally {
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
    global.fetch = origFetch;
  }
});
