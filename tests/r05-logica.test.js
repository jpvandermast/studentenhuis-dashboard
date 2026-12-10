'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const r05Logica = require('../public/js/r05-logica');

test('G1: getNotificationTarget routeert alle meldingssoorten naar het juiste tabblad', () => {
  assert.deepEqual(r05Logica.getNotificationTarget({ soort: 'maandag' }), { view: 'taken', subtab: 'mijn', label: 'Mijn taak' });
  assert.deepEqual(r05Logica.getNotificationTarget({ soort: 'dinsdag_herinnering' }), { view: 'taken', subtab: 'mijn', label: 'Mijn taak' });
  assert.deepEqual(r05Logica.getNotificationTarget({ soort: 'vrijdag_vuilnis' }), { view: 'taken', subtab: 'mijn', label: 'Mijn taak' });
  assert.deepEqual(r05Logica.getNotificationTarget({ soort: 'afgevinkt_checker' }), { view: 'taken', subtab: 'mijn', label: 'Mijn taak' });

  for (const s of ['ruil', 'ruil_ongedaan', 'ruilverzoek', 'ruil_goedgekeurd', 'ruil_afgewezen', 'ruil_admin']) {
    assert.deepEqual(r05Logica.getNotificationTarget({ soort: s }), { view: 'taken', subtab: 'ruilen', label: 'Ruilen' });
  }

  for (const s of ['activiteit_nieuw', 'activiteit_datum_gewijzigd', 'activiteit_herinnering_7d', 'activiteit_genodigde_toegevoegd']) {
    assert.deepEqual(r05Logica.getNotificationTarget({ soort: s }), { view: 'agenda', subtab: 'lijst', label: 'Agenda' });
  }

  for (const s of ['prikker_nieuw', 'prikker_herinnering_deadline', 'prikker_datum_gekozen']) {
    assert.deepEqual(r05Logica.getNotificationTarget({ soort: s }), { view: 'agenda', subtab: 'prikker', label: 'Datumprikker' });
  }

  assert.deepEqual(r05Logica.getNotificationTarget({ soort: 'verjaardag' }), { view: 'agenda', subtab: 'lijst', label: 'Verjaardag' });
  assert.deepEqual(r05Logica.getNotificationTarget({ soort: 'eetpoll_nieuw' }), { view: 'agenda', subtab: 'lijst', label: 'Samen eten' });
  assert.deepEqual(r05Logica.getNotificationTarget({ soort: 'test' }), { view: 'meer', subtab: null, label: 'Meer' });
  assert.deepEqual(r05Logica.getNotificationTarget({ soort: 'onbekend' }), { view: 'vandaag', subtab: null, label: 'Vandaag' });
});

test('G1: sortAndLimitNotifications sorteert nieuwste eerst, limiteert op 30 en telt ongelezen', () => {
  const items = [];
  for (let i = 1; i <= 35; i++) {
    items.push({
      id: `m-${String(i).padStart(2, '0')}`,
      soort: 'maandag',
      titel: `Melding ${i}`,
      created_at: new Date(Date.UTC(2026, 11, 1, 9, i, 0)).toISOString(),
      gelezen_op: i % 2 === 0 ? '2026-12-01T12:00:00Z' : null
    });
  }

  const limited = r05Logica.sortAndLimitNotifications(items, 30);
  assert.equal(limited.length, 30);
  assert.equal(limited[0].id, 'm-35');
  assert.equal(limited[29].id, 'm-06');

  // Binnen 6..35 zijn 15 oneven (ongelezen)
  assert.equal(r05Logica.countUnreadNotifications(limited), 15);
});

test('G2/G3: normalizeAgendaPrefs gebruikt veilige standaardwaarden en accepteert DB-kolommen en korte sleutels', () => {
  assert.deepEqual(r05Logica.normalizeAgendaPrefs(null), {
    huisactiviteiten: true,
    samen_eten_woonkamer: false,
    verjaardagen: false,
    huistaak: true
  });

  assert.deepEqual(r05Logica.normalizeAgendaPrefs({
    toon_huisactiviteiten: false,
    toon_samen_eten_woonkamer: true,
    toon_verjaardagen: true,
    toon_huistaak: false
  }), {
    huisactiviteiten: false,
    samen_eten_woonkamer: true,
    verjaardagen: true,
    huistaak: false
  });

  assert.deepEqual(r05Logica.normalizeAgendaPrefs({
    huisactiviteiten: true,
    verjaardagen: true
  }), {
    huisactiviteiten: true,
    samen_eten_woonkamer: false,
    verjaardagen: true,
    huistaak: true
  });
});

test('H4: getPushOptionsForSoort geeft zinvolle TTL en urgentie per meldingssoort', () => {
  assert.deepEqual(r05Logica.getPushOptionsForSoort('eetpoll_nieuw'), { TTL: 43200, urgency: 'normal' });
  assert.deepEqual(r05Logica.getPushOptionsForSoort('verjaardag'), { TTL: 43200, urgency: 'normal' });
  assert.deepEqual(r05Logica.getPushOptionsForSoort('vrijdag_vuilnis'), { TTL: 43200, urgency: 'normal' });
  assert.deepEqual(r05Logica.getPushOptionsForSoort('maandag'), { TTL: 86400, urgency: 'normal' });
  assert.deepEqual(r05Logica.getPushOptionsForSoort('dinsdag_herinnering'), { TTL: 172800, urgency: 'high' });
  assert.deepEqual(r05Logica.getPushOptionsForSoort('ruilverzoek'), { TTL: 259200, urgency: 'high' });
  assert.deepEqual(r05Logica.getPushOptionsForSoort('activiteit_nieuw'), { TTL: 259200, urgency: 'normal' });
  assert.deepEqual(r05Logica.getPushOptionsForSoort('test'), { TTL: 300, urgency: 'high' });
  assert.deepEqual(r05Logica.getPushOptionsForSoort('onbekend'), { TTL: 86400, urgency: 'normal' });
});
