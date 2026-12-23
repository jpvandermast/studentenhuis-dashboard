'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'public', 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(rootDir, 'public', 'sw.js'), 'utf8');
const navUiJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'nav-ui.js'), 'utf8');
const appJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'app.js'), 'utf8');
const agendaJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'agenda.js'), 'utf8');
const vandaagJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'vandaag.js'), 'utf8');
const settingsJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'settings.js'), 'utf8');
const macbookJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'macbook.js'), 'utf8');
const r04UiJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'r04-ui.js'), 'utf8');

test('B2/B5/B6/B7: mobiel behoudt 5 tabs, Vandaag heeft Boodschappen-kaart, Agenda Toevoegen, Meer heeft Boodschappen & verjaardag', () => {
  assert.match(html, /<nav[^>]*id="phone-bottom-nav"/);
  const tabs = [...navUiJs.matchAll(/\{\s*id:\s*'([^']+)',\s*label:/g)].map((m) => m[1]);
  assert.equal(tabs.length, 5);
  assert.deepEqual(tabs, ['vandaag', 'turven', 'taken', 'agenda', 'meer']);

  assert.match(vandaagJs, /vandaag-shop-form/);
  assert.match(vandaagJs, /vandaag-goto-boodschappen/);
  assert.match(vandaagJs, /Boodschappen/);

  assert.match(agendaJs, /ag-add-btn|ag-ipad-add/);
  assert.match(agendaJs, /Toevoegen/);
  assert.match(agendaJs, /Woonkamer/);
  assert.match(agendaJs, /Samen eten/);

  assert.match(settingsJs, /st-shop/);
  assert.match(settingsJs, /Boodschappen/);
  assert.match(settingsJs, /st-bday/);
  assert.match(settingsJs, /Jouw verjaardag/);
});

test('B11/B14/B15 (r06 F1): iPad heeft 6 vaste rail-onderdelen, Toevoegen en Boodschappen met Wie ben je?', () => {
  assert.match(html, /<nav[^>]*id="ipad-rail"/);
  const railBlock = appJs.match(/var IPAD_RAIL_ITEMS = \[([\s\S]*?)\];/);
  assert.ok(railBlock);
  const pages = [...railBlock[1].matchAll(/\['([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(pages, ['turven', 'baktijden', 'anytimers', 'taken', 'agenda', 'meer']);

  assert.match(r04UiJs, /openIpadBoodschappenModal/);
  assert.match(r04UiJs, /Wie ben je\?/);
});

test('B13 (r06 G4): MacBook beheer heeft verjaardag bij huisgenoten, eetpolls/woonkamer verwijderen en Boodschappen', () => {
  assert.match(macbookJs, /\['mshop', 'Boodschappen'/);
  assert.match(macbookJs, /mhg-dag/);
  assert.match(macbookJs, /adminSetVerjaardag/);
  assert.match(macbookJs, /deleteEetpoll/);
  assert.match(macbookJs, /deleteWoonkamerReservering/);
  assert.match(macbookJs, /deleteBoodschap/);
});

test('Z1: index.html en sw.js laden en cachen r04-logica.js en r04-ui.js', () => {
  for (const f of ['/js/r04-logica.js', '/js/r04-ui.js']) {
    assert.ok(html.includes(f), `${f} ontbreekt in public/index.html`);
    assert.ok(swJs.includes(f), `${f} ontbreekt in public/sw.js`);
  }
});
