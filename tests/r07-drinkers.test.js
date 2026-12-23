// Ronde 07: het bier van een huisactiviteit wordt alleen gedeeld door wie erbij is én meedrinkt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const lees = (f) => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');
const { getActivityDrinkers, splitActivityCostCents } = require('../public/js/activiteit-kosten.js');
const { getThisWeekEvents } = require('../public/js/vandaag-logica.js');

const HUIS = ['a', 'b', 'c', 'd', 'e'];
const ja = (...ids) => ids.map((id) => ({ huisgenoot_id: id, status: 'ja' }));
const som = (o) => o.reduce((s, r) => s + r.centen, 0);

test('A2/B1: iedereen die erbij is drinkt mee, behalve wie op "drinkt niet" staat', () => {
  const act = { genodigden: HUIS, aanwezigheid: ja('a', 'b', 'c').concat({ huisgenoot_id: 'd', status: 'nee' }) };
  assert.deepEqual(getActivityDrinkers(act, HUIS).drinkers, ['a', 'b', 'c']);
  const r = getActivityDrinkers({ ...act, niet_drinkers: ['b'] }, HUIS);
  assert.deepEqual(r.groep, ['a', 'b', 'c']);
  assert.deepEqual(r.drinkers, ['a', 'c']);
  assert.equal(r.niemandErbij, false);
});

test('B2: niemand erbij betekent alle genodigden, min wie niet meedrinkt', () => {
  const r = getActivityDrinkers({ genodigden: ['c', 'a', 'b'], aanwezigheid: [{ huisgenoot_id: 'a', status: 'nee' }], niet_drinkers: ['c'] }, HUIS);
  assert.equal(r.niemandErbij, true);
  assert.deepEqual(r.drinkers, ['a', 'b']);
});

test('B1: de verdeling klopt op de cent en restcenten gaan op huisvolgorde', () => {
  const drinkers = getActivityDrinkers({ genodigden: HUIS, aanwezigheid: ja('d', 'b', 'a', 'c'), niet_drinkers: ['c'] }, HUIS).drinkers;
  const delen = splitActivityCostCents(1000, drinkers);
  assert.deepEqual(delen.map((r) => [r.huisgenoot_id, r.centen]), [['a', 334], ['b', 333], ['d', 333]]);
  for (let centen = 0; centen < 200; centen += 1) assert.equal(som(splitActivityCostCents(centen, drinkers)), centen);
});

test('E1: "Deze week" toont alles op datum en tijd, zonder limiet van drie', () => {
  const ev = (kind, id, datum, van) => ({ kind, id, datum, van });
  const events = [
    ev('act', '4', '2026-12-26', '20:00'), ev('act', '3', '2026-12-25', '20:00'), ev('act', '2', '2026-12-24', '20:00'), ev('act', '1', '2026-12-23', '20:00'),
    ev('kamer', 'k', '2026-12-24', '14:00'), ev('eten', 'e', '2026-12-23', '18:00'), ev('jarig', 'j', '2026-12-23', ''),
    ev('taak', 't', '2026-12-23', ''), ev('eten', 'open', '2026-12-23', '18:00'), ev('act', 'later', '2026-12-30', '20:00'), ev('act', 'oud', '2026-12-22', '20:00')
  ];
  const uit = getThisWeekEvents(events, '2026-12-23', '2026-12-29', { rsvp: [], eetpolls: [{ id: 'open' }] });
  assert.deepEqual(uit.map((e) => e.id), ['j', 'e', '1', 'k', '2', '3', '4']);
});

test('D2: het turfpaneel noemt wie meedrinkt', () => {
  const app = lees('public/js/app.js');
  assert.match(app, /gedeeld door wie meedrinkt\./);
  assert.doesNotMatch(app, /gedeeld door wie erbij is/);
});

test('Migratie r07: alleen sd_, idempotent, RLS aan en niets voor niet-ingelogden', () => {
  const sql = lees('supabase/migration_r07.sql');
  assert.match(sql, /ALTER TABLE public\.sd_activiteit_niet_drinkers ENABLE ROW LEVEL SECURITY/);
  for (const m of sql.matchAll(/CREATE TABLE (IF NOT EXISTS )?public\.(\w+)/g)) assert.ok(m[1] && m[2].startsWith('sd_'), m[0]);
  for (const m of sql.matchAll(/^CREATE (OR REPLACE )?FUNCTION public\.(\w+)/gm)) assert.ok(m[1] && m[2].startsWith('sd_'), m[0]);
  assert.doesNotMatch(sql, /^\s*DROP (TABLE|FUNCTION)/m);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.sd_r07_admin_zet_deelnemer\(uuid, uuid, boolean, boolean\) FROM PUBLIC, anon;/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ''), /current_user/);
});

// Schermen en regels via de mock-server, die dezelfde regels volgt als de migratie.
const POORT = 5400 + Math.floor(Math.random() * 400);
const BASIS = `http://127.0.0.1:${POORT}`;
let server;
test.before(() => new Promise((resolve, reject) => {
  server = spawn(process.execPath, [path.join(__dirname, 'mock', 'server.js')], { env: { ...process.env, MOCK_PORT: String(POORT) } });
  server.stdout.on('data', (d) => { if (String(d).includes('actief')) resolve(); });
  server.on('error', reject);
}));
test.after(() => server.kill());
test.beforeEach(() => fetch(BASIS + '/__mock/reset', { method: 'POST' }));

async function rpc(wie, naam, body) {
  const res = await fetch(`${BASIS}/rest/v1/rpc/${naam}`, { method: 'POST', headers: { Authorization: 'Bearer mock-' + wie, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  return { status: res.status, data: await res.json() };
}
const zet = (wie, hg, erbij, drinkt, act = 'act-2') => rpc(wie, 'sd_r07_admin_zet_deelnemer', { p_activiteit_id: act, p_huisgenoot_id: hg, p_erbij: erbij, p_drinkt: drinkt });
const activiteit = async (wie, id = 'act-2') => (await rpc(wie, 'sd_get_huistaken_state')).data.activiteiten.find((a) => a.id === id);

test('A1/A4: alleen de beheerder past aan, ook achteraf en ook na een "nee"', async () => {
  assert.equal((await zet('hg-josse', 'hg-aimee', true, null)).status, 400);
  assert.equal((await zet('admin', 'hg-aimee', true, null)).status, 200);
  const act = await activiteit('hg-aimee');
  assert.deepEqual(act.drinkers.sort(), ['hg-aimee', 'hg-jesse', 'hg-josse', 'hg-lars']);
  assert.equal(act.mijn_deel_centen, 132);
  assert.equal((await activiteit('hg-josse')).mijn_deel_centen, 131);
  assert.equal((await activiteit('')).mijn_deel_centen, null, 'huis-iPad ziet geen eigen deel');
});

test('A3/B3: "drinkt niet" telt niet mee en de laatste drinker kan niet weg', async () => {
  await zet('admin', 'hg-josse', null, false);
  await zet('admin', 'hg-lars', null, false);
  assert.equal((await activiteit('hg-josse')).mijn_deel_centen, 0);
  assert.equal((await activiteit('hg-jesse')).mijn_deel_centen, 525);
  for (const poging of [await zet('admin', 'hg-jesse', null, false), await zet('admin', 'hg-jesse', false, null)]) {
    assert.equal(poging.status, 400);
    assert.match(poging.data.message, /laatste die meedrinkt/);
  }
});

test('Bijzonder geval: weggehaald en teruggezet betekent weer meedrinken', async () => {
  await zet('admin', 'hg-josse', null, false);
  await zet('admin', 'hg-josse', false, null);
  await zet('admin', 'hg-josse', true, null);
  assert.ok((await activiteit('hg-josse')).drinkers.includes('hg-josse'));
});

test('Ongedaan gemaakt bier telt niet mee', async () => {
  await rpc('admin', 'sd_admin_undo_turf', { p_turf_id: 't-borrel' });
  const act = await activiteit('hg-josse');
  assert.equal(act.turf_aantal, 0);
  assert.equal(act.mijn_deel_centen, 0);
});

test('A5/B5: een afgesloten maand verandert niet meer', async () => {
  const r = await zet('admin', 'hg-josse', null, false, 'act-3');
  assert.equal(r.status, 400);
  assert.match(r.data.message, /De maand november 2026 is afgesloten/);
  assert.equal((await activiteit('hg-josse', 'act-3')).mijn_deel_centen, 375);
});

test('B4: het jaaroverzicht telt precies de delen van wie meedrinkt', async () => {
  await zet('admin', 'hg-josse', null, false);
  const m = (await rpc('hg-josse', 'sd_get_jaaroverzicht')).data.lopende_maand;
  const borrel = m.regels.flatMap((r) => r.activiteiten_detail.filter((d) => d.activiteit_id === 'act-2').map((d) => [r.huisgenoot_naam, d.mijn_centen]));
  assert.deepEqual(borrel.sort(), [['Jesse', 262], ['Lars', 263]]);
  assert.equal(m.regels.reduce((s, r) => s + r.totaal_centen, 0), m.totaal_centen);
});
