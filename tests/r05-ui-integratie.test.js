'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'public', 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(rootDir, 'public', 'sw.js'), 'utf8');
const settingsJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'settings.js'), 'utf8');
const appJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'app.js'), 'utf8');
const r05UiJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'r05-ui.js'), 'utf8');

test('G1/Z1: belletje staat alleen in mobiele bovenbalk (nooit op iPad), 5 tabs en 3 iPad-tabs intact', () => {
  const navMatch = html.match(/<nav[^>]*id="phone-bottom-nav"[\s\S]*?<\/nav>/);
  assert.ok(navMatch);
  const tabs = [...navMatch[0].matchAll(/data-phone-nav="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs, ['vandaag', 'turven', 'taken', 'agenda', 'meer']);

  const phoneHeaderMatch = html.match(/<header[^>]*id="phone-header"[\s\S]*?<\/header>/);
  assert.ok(phoneHeaderMatch);
  assert.match(phoneHeaderMatch[0], /id="phone-bell-btn"/);
  assert.match(phoneHeaderMatch[0], /id="phone-bell-badge"/);

  const ipadTopbarMatch = html.match(/<header[^>]*id="ipad-topbar"[\s\S]*?<\/header>/);
  assert.ok(ipadTopbarMatch);
  assert.doesNotMatch(ipadTopbarMatch[0], /phone-bell-btn/);
  assert.doesNotMatch(ipadTopbarMatch[0], /Meldingen/);

  const ipadNavMatch = html.match(/<nav[^>]*id="ipad-nav"[\s\S]*?<\/nav>/);
  assert.ok(ipadNavMatch);
  const pages = [...ipadNavMatch[0].matchAll(/data-ipad-page="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(pages, ['turven', 'huistaken', 'agenda', 'instellingen']);
});

test('G1: r05-ui.js toont max 30 meldingen, markeert gelezen en opent bijbehorend onderdeel', () => {
  assert.match(r05UiJs, /fetchMijnMeldingen\(30\)/);
  assert.match(r05UiJs, /markMeldingGelezen/);
  assert.match(r05UiJs, /markAlleMeldingenGelezen/);
  assert.match(r05UiJs, /getNotificationTarget/);
  assert.match(appJs, /openPhoneMeldingen/);
});

test('G2/G3: Agenda op je telefoon heeft Huis & Persoonlijk schakelaars en verversvertraging-uitleg', () => {
  assert.match(settingsJs, /r05-ics-group-title">Huis</);
  assert.match(settingsJs, /r05-ics-group-title">Persoonlijk</);
  assert.match(settingsJs, /data-ics-pref="huisactiviteiten"[^>]*>[\s\S]*|Huisactiviteiten/);
  assert.match(settingsJs, /Samen eten en woonkamer/);
  assert.match(settingsJs, /Verjaardagen/);
  assert.match(settingsJs, /Mijn huistaak/);
  assert.match(settingsJs, /setAgendaVoorkeuren/);
  assert.match(settingsJs, /verversen zelf met vertraging/);
  assert.match(settingsJs, /geen nieuwe link toe te voegen/);
});

test('Z1: index.html en sw.js laden en cachen r05-logica.js en r05-ui.js', () => {
  for (const f of ['/js/r05-logica.js', '/js/r05-ui.js']) {
    assert.ok(html.includes(f), `${f} ontbreekt in public/index.html`);
    assert.ok(swJs.includes(f), `${f} ontbreekt in public/sw.js`);
  }
});
