'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const macbookJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'macbook.js'), 'utf8');
const swJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
const huistakenJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'huistaken.js'), 'utf8');
const settingsJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'settings.js'), 'utf8');

test('B1/B4/B9: mobiele onderbalk heeft exact 5 tabs in juiste volgorde en opent op Vandaag', () => {
  const navMatch = html.match(/<nav[^>]*id="phone-bottom-nav"[\s\S]*?<\/nav>/);
  assert.ok(navMatch, 'phone-bottom-nav ontbreekt');
  const navHtml = navMatch[0];

  const tabs = [...navHtml.matchAll(/data-phone-nav="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs, ['vandaag', 'turven', 'taken', 'agenda', 'meer']);

  assert.match(navHtml, /data-phone-nav="vandaag"[^>]*aria-current="page"/);
  assert.match(html, /class="device-mobiel phone-view-vandaag ipad-page-turven"/);
  assert.doesNotMatch(navHtml, /hamburger/i);
});

test('B10: iPad bovenbalk heeft Turven, Huistaken, Agenda en een tandwiel-knop zonder tekst', () => {
  const ipadMatch = html.match(/<nav[^>]*id="ipad-nav"[\s\S]*?<\/nav>/);
  assert.ok(ipadMatch, 'ipad-nav ontbreekt');
  const ipadHtml = ipadMatch[0];

  const pages = [...ipadHtml.matchAll(/data-ipad-page="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(pages, ['turven', 'huistaken', 'agenda', 'instellingen']);
  assert.match(ipadHtml, /data-ipad-page="turven"[^>]*aria-current="page"/);
  assert.match(ipadHtml, /ipad-nav-gear[^>]*data-ipad-page="instellingen"[^>]*aria-label="Instellingen"/);
});

test('B3/B6: Taken gebruikt 3 segmenten zonder geneste subtabs en Meer toont Instellingen & meer', () => {
  assert.match(huistakenJs, /\{ id: 'mijn', label: 'Mijn taak' \}/);
  assert.match(huistakenJs, /\{ id: 'rooster', label: 'Rooster' \}/);
  assert.match(huistakenJs, /\{ id: 'ruilen', label: 'Ruilen'/);
  assert.doesNotMatch(huistakenJs, /data-rooster-sub/);
  assert.match(huistakenJs, /openAllDescriptionsModal/);

  assert.match(settingsJs, /Instellingen &amp; meer/);
  assert.match(settingsJs, /Jouw app/);
  assert.match(settingsJs, /Overzichten/);
  assert.match(settingsJs, /Beheer/);
});

test('B12: MacBook zijbalk heeft de 4 vaste groepen en alle 12 onderdelen', () => {
  for (const groep of ['Algemeen', 'Turven & huis', 'Rooster & agenda', 'Systeem']) {
    assert.ok(macbookJs.includes(`title: '${groep}'`), `Groep ontbreekt in macbook.js: ${groep}`);
  }
  for (const id of [
    'overzicht', 'huisgenoten',
    'producten', 'correcties', 'maandafsluiting', 'anytimers', 'baktijden',
    'huistaken', 'ruilen', 'activiteiten',
    'meldingen', 'instellingen'
  ]) {
    assert.ok(macbookJs.includes(`id: '${id}'`), `Onderdeel ontbreekt in macbook.js: ${id}`);
  }
});

test('Z1: service worker cachet nieuwe navigatie- en Vandaag-bestanden', () => {
  for (const f of ['/js/nav-ui.js', '/js/vandaag-logica.js', '/js/vandaag.js']) {
    assert.ok(swJs.includes(f), `${f} ontbreekt in public/sw.js APP_SHELL`);
    assert.ok(html.includes(f), `${f} ontbreekt in public/index.html`);
  }
});
