'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const navUiJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'nav-ui.js'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'), 'utf8');
const macbookJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'macbook.js'), 'utf8');
const swJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
const huistakenJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'huistaken.js'), 'utf8');
const settingsJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'settings.js'), 'utf8');

test('B1/B4/B9: mobiele onderbalk heeft exact 5 tabs in juiste volgorde en opent op Vandaag', () => {
  assert.match(html, /<nav[^>]*id="phone-bottom-nav"/);
  const tabIds = [...navUiJs.matchAll(/\{\s*id:\s*'([^']+)',\s*label:/g)].map((m) => m[1]);
  assert.deepEqual(tabIds, ['vandaag', 'turven', 'taken', 'agenda', 'meer']);
  assert.match(html, /class="device-mobiel phone-view-vandaag ipad-page-turven"/);
  assert.doesNotMatch(navUiJs, /hamburger/i);
});

test('B10 (r06 F1): iPad zijbalk links heeft 6 onderdelen en opent op Turven', () => {
  assert.match(html, /<nav[^>]*id="ipad-rail"/);
  const railBlock = appJs.match(/var IPAD_RAIL_ITEMS = \[([\s\S]*?)\];/);
  assert.ok(railBlock, 'IPAD_RAIL_ITEMS ontbreekt in app.js');
  const pages = [...railBlock[1].matchAll(/\['([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(pages, ['turven', 'baktijden', 'anytimers', 'taken', 'agenda', 'meer']);
  assert.match(html, /ipad-page-turven/);
});

test('B3/B6 (r06 D1/E3): Taken gebruikt 3 segmenten zonder geneste subtabs, uitleg bij tikken op taak en Meer toont secties', () => {
  assert.match(huistakenJs, /\{ id: 'mijn', label: 'Mijn taak' \}/);
  assert.match(huistakenJs, /\{ id: 'rooster', label: 'Rooster' \}/);
  assert.match(huistakenJs, /\{ id: 'ruilen', label: 'Ruilen'/);
  assert.doesNotMatch(huistakenJs, /data-rooster-sub/);
  assert.match(huistakenJs, /openTaskDescriptionSheet|taak\.beschrijving/);

  assert.match(settingsJs, />Meer</);
  assert.match(settingsJs, /Van het huis/);
  assert.match(settingsJs, /Deze app/);
  assert.match(settingsJs, /Account/);
  assert.match(settingsJs, /Beheer/);
});

test('B12 (r06 G1): MacBook zijbalk heeft de 5 vaste groepen en alle 12 onderdelen', () => {
  for (const groep of ['', 'Huis', 'Turven', 'Planning', 'App']) {
    assert.ok(macbookJs.includes(`title: '${groep}'`), `Groep ontbreekt in macbook.js: ${groep}`);
  }
  for (const id of [
    'over',
    'hg', 'mshop',
    'mturf', 'prod', 'maandA', 'many', 'mbak',
    'mtaken', 'mag',
    'mmeld', 'minst'
  ]) {
    assert.ok(macbookJs.includes(`['${id}'`), `Onderdeel ontbreekt in macbook.js: ${id}`);
  }
});

test('Z1: service worker cachet nieuwe navigatie- en Vandaag-bestanden', () => {
  for (const f of ['/js/nav-ui.js', '/js/vandaag-logica.js', '/js/vandaag.js']) {
    assert.ok(swJs.includes(f), `${f} ontbreekt in public/sw.js APP_SHELL`);
    assert.ok(html.includes(f), `${f} ontbreekt in public/index.html`);
  }
});
