'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vandaagLogic = require('../public/js/vandaag-logica');

test('B2: isPrikkerClosingSoon herkent open uitgenodigde prikker binnen 3 dagen en sluit anderen uit', () => {
  const now = new Date('2026-12-10T12:00:00+01:00'); // Amsterdam: 2026-12-10
  const base = {
    id: 'p1',
    status: 'open',
    voor_iedereen: true,
    genodigden: [],
    antwoorden: []
  };

  assert.equal(vandaagLogic.isPrikkerClosingSoon({ ...base, deadline: '2026-12-10' }, 'hg1', now), true);
  assert.equal(vandaagLogic.isPrikkerClosingSoon({ ...base, deadline: '2026-12-13' }, 'hg1', now), true);
  assert.equal(vandaagLogic.isPrikkerClosingSoon({ ...base, deadline: '2026-12-14' }, 'hg1', now), false);
  assert.equal(vandaagLogic.isPrikkerClosingSoon({ ...base, deadline: '2026-12-09' }, 'hg1', now), false);
  assert.equal(vandaagLogic.isPrikkerClosingSoon({ ...base, status: 'gesloten', deadline: '2026-12-11' }, 'hg1', now), false);
  assert.equal(vandaagLogic.isPrikkerClosingSoon({ ...base, deadline: '2026-12-11', antwoorden: [{ huisgenoot_id: 'hg1' }] }, 'hg1', now), false);
  assert.equal(vandaagLogic.isPrikkerClosingSoon({ ...base, deadline: '2026-12-11', voor_iedereen: false, genodigden: ['hg2'] }, 'hg1', now), false);
});

test('B2: collectOpenActions verzamelt RSVP, niet-verlopen inkomende ruilverzoeken en bijna-sluitende prikkers', () => {
  const now = new Date('2026-12-10T12:00:00+01:00');
  const actions = vandaagLogic.collectOpenActions({
    myId: 'hg1',
    currentMonday: '2026-12-07',
    nowDate: now,
    activiteiten: [
      { id: 'a1', titel: 'Kerstdiner', datum: '2026-12-20', hele_dag: true, voor_iedereen: true, aanwezigheid: [] },
      { id: 'a2', titel: 'Al geantwoord', datum: '2026-12-18', hele_dag: true, voor_iedereen: true, aanwezigheid: [{ huisgenoot_id: 'hg1', status: 'ja' }] },
      { id: 'a3', titel: 'Al geweest', datum: '2026-12-08', hele_dag: true, voor_iedereen: true, aanwezigheid: [] }
    ],
    ruilverzoeken: [
      { id: 'r1', status: 'open', aanvrager_id: 'hg2', ontvanger_id: 'hg1', items: [{ week_maandag: '2026-12-14' }] },
      { id: 'r2', status: 'open', aanvrager_id: 'hg3', ontvanger_id: 'hg1', items: [{ week_maandag: '2026-11-30' }] }, // verlopen
      { id: 'r3', status: 'open', aanvrager_id: 'hg1', ontvanger_id: 'hg2', items: [{ week_maandag: '2026-12-14' }] } // uitgaand
    ],
    prikkers: [
      { id: 'p1', titel: 'Skivakantie', status: 'open', deadline: '2026-12-12', voor_iedereen: true, antwoorden: [] },
      { id: 'p2', titel: 'Later', status: 'open', deadline: '2026-12-20', voor_iedereen: true, antwoorden: [] }
    ]
  });

  assert.equal(actions.rsvp.length, 1);
  assert.equal(actions.rsvp[0].id, 'a1');
  assert.equal(actions.ruilInkomend.length, 1);
  assert.equal(actions.ruilInkomend[0].id, 'r1');
  assert.equal(actions.ruilUitgaand.length, 1);
  assert.equal(actions.prikkers.length, 1);
  assert.equal(actions.prikkers[0].id, 'p1');
  assert.equal(actions.totalCount, 3);

  const empty = vandaagLogic.collectOpenActions({ myId: 'hg1', currentMonday: '2026-12-07', nowDate: now });
  assert.equal(empty.totalCount, 0);
});

test('B2: getNextUpcomingActivity kiest eerstvolgende uitgenodigde activiteit en geeft RSVP-status terug', () => {
  const now = new Date('2026-12-10T12:00:00+01:00');
  const next = vandaagLogic.getNextUpcomingActivity([
    { id: 'a0', titel: 'Gisteren', datum: '2026-12-09', hele_dag: true, voor_iedereen: true },
    { id: 'a1', titel: 'Niet voor mij', datum: '2026-12-11', hele_dag: true, voor_iedereen: false, genodigden: ['hg2'] },
    { id: 'a2', titel: 'Later', datum: '2026-12-15', hele_dag: true, voor_iedereen: true },
    {
      id: 'a3', titel: 'Bierproeverij', datum: '2026-12-12', hele_dag: false, start_tijd: '20:00',
      voor_iedereen: true, aanwezigheid: [{ huisgenoot_id: 'hg1', status: 'ja' }]
    }
  ], 'hg1', now);

  assert.ok(next);
  assert.equal(next.activiteit.id, 'a3');
  assert.equal(next.myStatus, 'ja');
});

test('B2: getMyDefaultTurfSummary kiest standaardproduct en berekent maandstand voor Vandaag', () => {
  const sum = vandaagLogic.getMyDefaultTurfSummary({
    producten: [
      { id: 'p-fris', naam: 'Fris', is_standaard: false, prijs_centen: 65 },
      { id: 'p-bier', naam: 'Bier', is_standaard: true, prijs_centen: 80 }
    ],
    huisgenoten: [{ id: 'hg1', naam: 'Josse' }],
    tellingen: [{ huisgenoot_id: 'hg1', totaal_aantal: 14, totaal_centen: 1120, per_product: [] }],
    laatste_turf: { huisgenoot_naam: 'Josse', product_naam: 'Bier', aantal: 1, seconden_over: 590 }
  }, 'hg1');

  assert.equal(sum.defaultProduct.id, 'p-bier');
  assert.equal(sum.me.naam, 'Josse');
  assert.equal(sum.totaalAantal, 14);
  assert.equal(sum.totaalCenten, 1120);
  assert.equal(sum.laatsteTurf.seconden_over, 590);
});
