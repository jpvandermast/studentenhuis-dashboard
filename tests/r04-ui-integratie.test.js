'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'public', 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(rootDir, 'public', 'sw.js'), 'utf8');
const agendaJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'agenda.js'), 'utf8');
const vandaagJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'vandaag.js'), 'utf8');
const settingsJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'settings.js'), 'utf8');
const macbookJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'macbook.js'), 'utf8');
const adminJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'admin.js'), 'utf8');
const r04UiJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'r04-ui.js'), 'utf8');

test('B2/B5/B6/B7: mobiel behoudt 5 tabs, Vandaag heeft Boodschappen-kaart, Agenda + Toevoegen, Meer heeft Boodschappenlijst & Mijn verjaardag', () => {
  const navMatch = html.match(/<nav[^>]*id="phone-bottom-nav"[\s\S]*?<\/nav>/);
  assert.ok(navMatch);
  const tabs = [...navMatch[0].matchAll(/data-phone-nav="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(tabs.length, 5);
  assert.deepEqual(tabs, ['vandaag', 'turven', 'taken', 'agenda', 'meer']);

  assert.match(vandaagJs, /vandaag-shop-form/);
  assert.match(vandaagJs, /vandaag-goto-boodschappen/);
  assert.match(vandaagJs, /Alles bekijken/);

  assert.match(agendaJs, /btn-agenda-add-menu/);
  assert.match(agendaJs, /\+ Toevoegen/);
  assert.match(agendaJs, /Woonkamer reserveren/);
  assert.match(agendaJs, /Samen eten/);

  assert.match(settingsJs, /meer-open-boodschappen/);
  assert.match(settingsJs, /Boodschappenlijst/);
  assert.match(settingsJs, /meer-open-verjaardag/);
  assert.match(settingsJs, /Mijn verjaardag/);
});

test('B11/B14/B15: iPad heeft geen nieuwe hoofdtabs, wel + Toevoegen en Boodschappen-knop op Turven', () => {
  const ipadMatch = html.match(/<nav[^>]*id="ipad-nav"[\s\S]*?<\/nav>/);
  assert.ok(ipadMatch);
  const pages = [...ipadMatch[0].matchAll(/data-ipad-page="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(pages, ['turven', 'huistaken', 'agenda', 'instellingen']);

  assert.match(html, /id="btn-open-ipad-boodschappen"/);
  assert.match(r04UiJs, /openIpadBoodschappenModal/);
  assert.match(r04UiJs, /Wie ben je\?/);
});

test('B13: MacBook admin heeft verjaardag bij huisgenoten, eetpolls/woonkamer verwijderen en Boodschappenlijst', () => {
  assert.match(macbookJs, /id: 'boodschappen', label: 'Boodschappenlijst'/);
  assert.match(adminJs, /hg-bday-dag/);
  assert.match(adminJs, /adminSetVerjaardag/);
  assert.match(adminJs, /data-admin-del-eetpoll/);
  assert.match(adminJs, /data-admin-del-wk/);
  assert.match(adminJs, /data-admin-del-boodschap/);
});

test('Z1: index.html en sw.js laden en cachen r04-logica.js en r04-ui.js', () => {
  for (const f of ['/js/r04-logica.js', '/js/r04-ui.js']) {
    assert.ok(html.includes(f), `${f} ontbreekt in public/index.html`);
    assert.ok(swJs.includes(f), `${f} ontbreekt in public/sw.js`);
  }
});
