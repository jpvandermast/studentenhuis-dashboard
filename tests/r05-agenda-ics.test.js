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
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(code) { this.statusCode = code; return this; },
    send(data) { this.body = data; return this; }
  };
}

function createAgendaFixture() {
  return {
    huisgenoten: [
      { id: 'hg-1', naam: 'Josse', actief: true, verjaardag_dag: 14, verjaardag_maand: 5 },
      { id: 'hg-2', naam: 'Annabel', actief: true, verjaardag_dag: 29, verjaardag_maand: 2 },
      { id: 'hg-oud', naam: 'Oud', actief: false, verjaardag_dag: 20, verjaardag_maand: 12 }
    ],
    cfg: {
      id: 1,
      start_maandag: '2026-11-16',
      huisgenoot_volgorde: ['hg-1', 'hg-2']
    },
    taken: [
      { id: 't-1', slug: 'keuken-1', naam: 'keuken 1', is_vrij: false, is_checker: false, is_vuilnis: false, volgorde: 0, uitvoerdagen: [1], beschrijving: ['aanrecht'] },
      { id: 't-2', slug: 'vuilnis', naam: 'vuilnis', is_vrij: false, is_checker: false, is_vuilnis: true, volgorde: 1, uitvoerdagen: [1, 5], beschrijving: ['zakken'] }
    ],
    activiteiten: [
      { id: 'act-1', titel: 'Huisavond', datum: '2026-12-18', hele_dag: true, voor_iedereen: true }
    ],
    genodigden: [],
    eetpolls: [
      { id: 'poll-1', datum: '2026-12-15', wat: 'Pasta pesto', maker_id: 'hg-1' }
    ],
    eetpollAntwoorden: [
      { poll_id: 'poll-1', huisgenoot_id: 'hg-1', status: 'ja' },
      { poll_id: 'poll-1', huisgenoot_id: 'hg-2', status: 'ja' }
    ],
    woonkamerReserveringen: [
      { id: 'wk-1', datum: '2026-12-19', start_tijd: '21:00', eind_tijd: '01:00', eind_volgende_dag: true, omschrijving: 'Filmavond', maker_id: 'hg-2' }
    ]
  };
}

test('G2/G3: buildIcsCalendar respecteert alle 4 schakelaars en defaults zonder nieuwe link', () => {
  const { buildIcsCalendar } = require('../api/agenda/[token].js');
  const fx = createAgendaFixture();

  const baseInput = {
    huisgenootId: 'hg-1',
    currentMonday: '2026-12-14',
    actStart: '2026-12-01',
    actEnd: '2027-06-01',
    cfg: fx.cfg,
    taken: fx.taken,
    vasteRuilen: [],
    weekRuilen: [],
    overdrachten: [],
    activiteiten: fx.activiteiten,
    genodigden: fx.genodigden,
    huisgenoten: fx.huisgenoten,
    eetpolls: fx.eetpolls,
    eetpollAntwoorden: fx.eetpollAntwoorden,
    woonkamerReserveringen: fx.woonkamerReserveringen,
    dtstamp: '20261210T090000Z'
  };

  // 1. Standaard (null voorkeuren): huistaak + huisactiviteiten aan; samen eten/woonkamer & verjaardagen uit
  const icsDefault = buildIcsCalendar({ ...baseInput, prefs: null });
  assert.match(icsDefault, /CATEGORIES:Huistaak/);
  assert.match(icsDefault, /CATEGORIES:Huisactiviteit/);
  assert.doesNotMatch(icsDefault, /CATEGORIES:Samen eten/);
  assert.doesNotMatch(icsDefault, /CATEGORIES:Woonkamer/);
  assert.doesNotMatch(icsDefault, /CATEGORIES:Verjaardag/);

  // 2. Mijn huistaak uit + Verjaardagen aan (G3-acceptatiecheck)
  const icsNoTaskPlusBday = buildIcsCalendar({
    ...baseInput,
    prefs: {
      toon_huisactiviteiten: true,
      toon_samen_eten_woonkamer: false,
      toon_verjaardagen: true,
      toon_huistaak: false
    }
  });
  assert.doesNotMatch(icsNoTaskPlusBday, /CATEGORIES:Huistaak/);
  assert.match(icsNoTaskPlusBday, /CATEGORIES:Huisactiviteit/);
  assert.match(icsNoTaskPlusBday, /CATEGORIES:Verjaardag/);
  assert.match(icsNoTaskPlusBday, /Josse is jarig/);
  // 29 feb buiten schrikkeljaar in 2027 -> 28 feb (20270228)
  assert.match(icsNoTaskPlusBday, /DTSTART;VALUE=DATE:20270228[\s\S]*?Annabel is jarig/);
  // Inactieve huisgenoot verschijnt niet
  assert.doesNotMatch(icsNoTaskPlusBday, /Oud is jarig/);

  // 3. Samen eten en woonkamer aan (incl. reservering na middernacht naar 20 dec)
  const icsAll = buildIcsCalendar({
    ...baseInput,
    prefs: {
      huisactiviteiten: false,
      samen_eten_woonkamer: true,
      verjaardagen: false,
      huistaak: false
    }
  });
  assert.doesNotMatch(icsAll, /CATEGORIES:Huistaak/);
  assert.doesNotMatch(icsAll, /CATEGORIES:Huisactiviteit/);
  assert.match(icsAll, /SUMMARY:Samen eten: Pasta pesto/);
  assert.match(icsAll, /SUMMARY:Woonkamer: Annabel/);
  assert.match(icsAll, /DTSTART;TZID=Europe\/Amsterdam:20261219T210000/);
  assert.match(icsAll, /DTEND;TZID=Europe\/Amsterdam:20261220T010000/);

  for (const line of icsAll.split('\r\n')) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75, 'regel te lang: ' + line);
  }
});

test('G3: handler leest voorkeuren uit sd_agenda_tokens en filtert live op dezelfde token-URL', async () => {
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origFetch = global.fetch;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  delete require.cache[require.resolve('../api/agenda/[token].js')];
  const handler = require('../api/agenda/[token].js');

  const today = new Date().toISOString().slice(0, 10);
  const [, tMon, tDay] = today.split('-').map(Number);

  let tokenPrefs = {
    huisgenoot_id: 'hg-1',
    toon_huisactiviteiten: true,
    toon_samen_eten_woonkamer: false,
    toon_verjaardagen: true,
    toon_huistaak: false
  };

  global.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/sd_agenda_tokens?token=eq.')) return mockResp(200, [tokenPrefs]);
    if (u.includes('/sd_activiteiten')) return mockResp(200, [{ id: 'a1', titel: 'Huisavond', datum: today, hele_dag: true, voor_iedereen: true }]);
    if (u.includes('/sd_activiteit_genodigden')) return mockResp(200, []);
    if (u.includes('/sd_huisgenoten')) {
      return mockResp(200, [{ id: 'hg-1', naam: 'Josse', actief: true, verjaardag_dag: tDay, verjaardag_maand: tMon }]);
    }
    throw new Error('Onverwachte fetch voor uitgeschakelde onderdelen: ' + u);
  };

  try {
    const res = mockRes();
    await handler({ method: 'GET', query: { token: '0123456789abcdef0123456789abcdef.ics' } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.body, /Huisavond/);
    assert.match(res.body, /Josse is jarig/);
    assert.doesNotMatch(res.body, /CATEGORIES:Huistaak/);
  } finally {
    global.fetch = origFetch;
    if (origKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
  }
});
