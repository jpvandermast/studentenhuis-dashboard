// Regressietest: Beheer las velden die de echte query's niet teruggeven (huisgenoot_naam,
// product_naam, aantal, maand_naam, regels). Hier haalt de echte api.js de gegevens op bij de
// mock-server, die alleen kolommen uit het echte databaseschema kent.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');

const PUBLIC = path.resolve(__dirname, '..', 'public');
const POORT = 4800 + Math.floor(Math.random() * 500);
const URL_MOCK = `http://127.0.0.1:${POORT}`;
let server;

test.before(() => new Promise((resolve, reject) => {
  server = spawn(process.execPath, [path.join(__dirname, 'mock', 'server.js')], { env: { ...process.env, MOCK_PORT: String(POORT) } });
  server.stdout.on('data', (d) => { if (String(d).includes('actief')) resolve(); });
  server.on('error', reject);
  server.on('exit', (code) => reject(new Error('Mock-server stopte: ' + code)));
}));
test.after(() => server.kill());

function maakElement() {
  const knoppen = {};
  return {
    innerHTML: '',
    querySelector(s) { return (knoppen[s] = knoppen[s] || { addEventListener(_, f) { this.klik = f; } }); },
    querySelectorAll(s) {
      const attr = s.slice(1, -1);
      return [...this.innerHTML.matchAll(new RegExp(attr + '="([^"]*)"', 'g'))].map((m) => {
        const el = { getAttribute: () => m[1], addEventListener(_, f) { this.klik = f; } };
        (knoppen[s + m[1]] = el);
        return el;
      });
    },
    klik(s) { knoppen[s].klik(); }
  };
}

function laadBeheer() {
  const main = maakElement();
  const rail = maakElement();
  const box = { console, setTimeout, clearTimeout, setInterval, clearInterval, fetch, Headers, Request, Response, URL, URLSearchParams, AbortController, TextEncoder, TextDecoder, WebSocket: class {}, Intl };
  box.window = box.self = box.globalThis = box;
  box.addEventListener = () => {};
  box.navigator = { onLine: true, userAgent: '' };
  box.location = { href: URL_MOCK, hostname: '127.0.0.1', origin: URL_MOCK, search: '', hash: '' };
  box.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  box.document = {
    readyState: 'loading', visibilityState: 'visible', addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
    getElementById: (id) => ({ 'macbook-main-area': main, 'macbook-rail': rail }[id] || null)
  };
  vm.createContext(box);
  ['vendor/supabase.min.js', 'js/config.js', 'js/utils.js', 'js/ds-icons.js', 'js/ds-ui.js', 'js/product-keuze.js', 'js/api.js', 'js/macbook.js']
    .forEach((f) => vm.runInContext(fs.readFileSync(path.join(PUBLIC, f), 'utf8'), box, { filename: f }));
  const SD = box.SD;
  SD.CONFIG.SUPABASE_URL = URL_MOCK;
  SD.settings = { getAuthState: () => ({ isAdmin: true }) };
  SD.offline = { getEffectiveState: () => ({ voorraad_bijhouden: true }) };
  const panelen = [];
  SD.dsUi.openPanel = (p) => panelen.push(p);
  SD.dsUi.showToast = (tekst, opties) => { SD.laatsteToast = opties; };
  return { SD, main, panelen };
}

const rij = (html, tekst) => html.split('<tr>').slice(1).find((r) => r.includes(tekst)) || '';

test('Beheer toont namen, aantallen en ongedaan gemaakte turven uit de echte query-vorm', async () => {
  const { SD, main, panelen } = laadBeheer();
  await SD.macbook.refreshAll();

  for (const sectie of ['over', 'mturf']) {
    SD.macbook.setSection(sectie);
    const html = main.innerHTML;
    assert.match(rij(html, 'Eline'), /Bier × 12/, sectie);
    assert.match(rij(html, 'Huisavond'), /Bier × 4/, sectie + ': turf op huisactiviteit');
    assert.match(rij(html, 'Sophie'), /<s [^>]*>Bier × 2<\/s>.*Ongedaan/, sectie + ': ongedaan');
    assert.doesNotMatch(html, /Drankje|>\?</, sectie);
    assert.doesNotMatch(html, /undefined|NaN/, sectie);
    assert.match(rij(html, 'Laurens'), /Bier × 15 <span class="open">Offline</, sectie);
    assert.doesNotMatch(html, /Waar<|tablet/, sectie + ': geen kolom Waar');
  }
  assert.match(rij(main.innerHTML, 'Bier × -1'), /Lars.*<span class="open">Correctie</);
  assert.doesNotMatch(rij(main.innerHTML, 'Eline'), /class="open"/, 'gewone turf heeft geen label');
  assert.doesNotMatch(main.innerHTML, /data-mb-turf-del="t-ongedaan"/, 'ongedaan turf is niet nog eens weg te halen');
  assert.match(rij(main.innerHTML, 'Krat erbij'), /Bier<\/td><td class="num">\+24</);
  assert.match(rij(main.innerHTML, '-3<'), /Fris/);

  // Weghalen markeert de turf; ongedaan maken herstelt hem
  main.klik('[data-mb-turf-del]t-3');
  assert.match(rij(main.innerHTML, 'Eline'), /Ongedaan/);
  SD.laatsteToast.onUndo();
  assert.doesNotMatch(rij(main.innerHTML, 'Eline'), /Ongedaan/);

  SD.macbook.setSection('maandA');
  assert.match(main.innerHTML, /November 2026/);
  main.klik('[data-mnd-open]2026-11');
  assert.equal(panelen[0].title, 'November 2026');
  const namen = [...panelen[0].html.matchAll(/data-ma-rs-naam="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(namen, ['Aimee', 'Josse', 'Lars', 'Sophie'], 'bedragen per persoon in huisvolgorde');

  SD.macbook.setSection('mmeld');
  assert.match(rij(main.innerHTML, 'Ruilverzoek van Lars'), /Josse/);
});

test('Mock-server weigert kolommen die niet in de echte database staan', async () => {
  const lees = (q) => fetch(`${URL_MOCK}/rest/v1/${q}`);
  assert.equal((await lees('sd_turven?select=id,huisgenoot_naam')).status, 400);
  assert.equal((await lees('sd_turven?select=id,sd_huisgenoten(naam)')).status, 400);
  assert.equal((await lees('sd_maandoverzichten?select=*,regels')).status, 400);
  const turven = await (await lees('sd_turven?select=*&order=created_at.desc&limit=2')).json();
  assert.equal(turven.length, 2);
  assert.ok(!('product_naam' in turven[0]));
});
