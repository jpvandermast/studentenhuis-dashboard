'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'public', 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(rootDir, 'public', 'sw.js'), 'utf8');
const navUiJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'nav-ui.js'), 'utf8');
const vandaagJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'vandaag.js'), 'utf8');
const settingsJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'settings.js'), 'utf8');
const appJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'app.js'), 'utf8');
const r05UiJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'r05-ui.js'), 'utf8');

test('G1/Z1: belletje staat alleen op mobiel Vandaag (nooit op iPad), 5 mobiele tabs en 6 iPad-railonderdelen intact', () => {
  assert.match(html, /<nav[^>]*id="phone-bottom-nav"/);
  const tabs = [...navUiJs.matchAll(/\{\s*id:\s*'([^']+)',\s*label:/g)].map((m) => m[1]);
  assert.deepEqual(tabs, ['vandaag', 'turven', 'taken', 'agenda', 'meer']);

  assert.match(vandaagJs, /id="phone-bell-btn"/);
  assert.match(vandaagJs, /id="phone-bell-badge"/);

  const railBlock = appJs.match(/var IPAD_RAIL_ITEMS = \[([\s\S]*?)\];/);
  assert.ok(railBlock);
  assert.doesNotMatch(railBlock[1], /bell|melding/i);
  const pages = [...railBlock[1].matchAll(/\['([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(pages, ['turven', 'baktijden', 'anytimers', 'taken', 'agenda', 'meer']);
});

test('G1: r05-ui.js toont max 30 meldingen, markeert gelezen en opent bijbehorend onderdeel', () => {
  assert.match(r05UiJs, /fetchMijnMeldingen\(30\)/);
  assert.match(r05UiJs, /markMeldingGelezen/);
  assert.match(r05UiJs, /markAlleMeldingenGelezen/);
  assert.match(r05UiJs, /getNotificationTarget/);
  assert.match(appJs, /openPhoneMeldingen/);
});

test('G2/G3: Agenda op je telefoon heeft Huis & Persoonlijk schakelaars en verversvertraging-uitleg', () => {
  assert.match(settingsJs, />Huis</);
  assert.match(settingsJs, />Persoonlijk</);
  assert.match(settingsJs, /togRow\('huisactiviteiten', 'Huisactiviteiten'\)/);
  assert.match(settingsJs, /Samen eten en woonkamer/);
  assert.match(settingsJs, /Verjaardagen/);
  assert.match(settingsJs, /Mijn huistaak/);
  assert.match(settingsJs, /setAgendaVoorkeuren/);
  assert.match(settingsJs, /verversen zelf met vertraging/);
  assert.match(settingsJs, /werken direct in je bestaande link/);
});

test('Z1: index.html en sw.js laden en cachen r05-logica.js en r05-ui.js', () => {
  for (const f of ['/js/r05-logica.js', '/js/r05-ui.js']) {
    assert.ok(html.includes(f), `${f} ontbreekt in public/index.html`);
    assert.ok(swJs.includes(f), `${f} ontbreekt in public/sw.js`);
  }
});
