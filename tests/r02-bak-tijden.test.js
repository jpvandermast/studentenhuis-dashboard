'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const bak = require('../public/js/bak-tijden-logica');

test('J2/J3/J5: tijd inlezen naar tienden en opmaken met Nederlandse komma', () => {
  // Seconden-invoertype
  assert.deepEqual(bak.parseTijdNaarTienden('seconden', '3,4'), { ok: true, tienden: 34 });
  assert.deepEqual(bak.parseTijdNaarTienden('seconden', '12.5'), { ok: true, tienden: 125 });
  assert.deepEqual(bak.parseTijdNaarTienden('seconden', '7'), { ok: true, tienden: 70 });
  assert.equal(bak.formatTienden(34, 'seconden'), '3,4 s');
  assert.equal(bak.formatTienden(125, 'seconden'), '12,5 s');

  // Minuten + seconden-invoertype
  assert.deepEqual(bak.parseTijdNaarTienden('minuten_seconden', { minuten: '0', seconden: '48,2' }), { ok: true, tienden: 482 });
  assert.deepEqual(bak.parseTijdNaarTienden('minuten_seconden', { minuten: '1', seconden: '5,4' }), { ok: true, tienden: 654 });
  assert.equal(bak.formatTienden(482, 'minuten_seconden'), '0:48,2');
  assert.equal(bak.formatTienden(654, 'minuten_seconden'), '1:05,4');

  // Ongeldige invoer: <= 0, >= 60 min, > 1 decimaal, seconden >= 60 bij min+sec
  assert.equal(bak.parseTijdNaarTienden('seconden', '0').ok, false);
  assert.equal(bak.parseTijdNaarTienden('seconden', '-1,2').ok, false);
  assert.equal(bak.parseTijdNaarTienden('seconden', '3600').ok, false); // exact 60 min niet toegestaan
  assert.equal(bak.parseTijdNaarTienden('seconden', '3,45').ok, false);
  assert.equal(bak.parseTijdNaarTienden('minuten_seconden', { minuten: '0', seconden: '0' }).ok, false);
  assert.equal(bak.parseTijdNaarTienden('minuten_seconden', { minuten: '0', seconden: '60,0' }).ok, false);
  assert.equal(bak.parseTijdNaarTienden('minuten_seconden', { minuten: '60', seconden: '0,1' }).ok, false);
});

test('K1/K2: podium toont max 1 plek per persoon, gelijke tijd eerst gezet hoger, en negeert inactieven', () => {
  const tijden = [
    { id: 't1', soort_id: 's1', huisgenoot_id: 'h1', tienden: 42, aangemaakt_op: '2026-12-01T10:00:00Z' },
    { id: 't2', soort_id: 's1', huisgenoot_id: 'h1', tienden: 35, aangemaakt_op: '2026-12-02T10:00:00Z' }, // sneller van h1
    { id: 't3', soort_id: 's1', huisgenoot_id: 'h2', tienden: 42, aangemaakt_op: '2026-12-02T11:00:00Z' }, // 42s door h2
    { id: 't4', soort_id: 's1', huisgenoot_id: 'h3', tienden: 42, aangemaakt_op: '2026-12-02T09:00:00Z' }, // 42s eerder door h3 -> boven h2!
    { id: 't5', soort_id: 's1', huisgenoot_id: 'h4', tienden: 50, aangemaakt_op: '2026-12-03T10:00:00Z' },
    { id: 't6', soort_id: 's1', huisgenoot_id: 'h-inactief', tienden: 19, aangemaakt_op: '2026-12-04T10:00:00Z' },
    { id: 't7', soort_id: 's1', huisgenoot_id: 'h4', tienden: 20, aangemaakt_op: '2026-12-05T10:00:00Z', verwijderd_op: '2026-12-05T11:00:00Z' }
  ];

  const podium = bak.berekenPodium(tijden, 's1', ['h1', 'h2', 'h3', 'h4']);
  assert.equal(podium.length, 3);
  assert.deepEqual(podium.map((p) => p.huisgenoot_id), ['h1', 'h3', 'h2']);
  assert.equal(podium[0].tienden, 35);

  // Minder dan 3 tijden -> alleen gevulde plekken
  const smallPodium = bak.berekenPodium(tijden.slice(0, 2), 's1', ['h1', 'h2']);
  assert.equal(smallPodium.length, 1);
  assert.equal(smallPodium[0].huisgenoot_id, 'h1');

  // Geen tijden -> lege array
  assert.deepEqual(bak.berekenPodium(tijden, 's-onbekend', ['h1']), []);
});

test('K3/K4/M4: record-feed detecteert eerste record, strikt sneller, verwijderen herrekent, verborgen soort verbergt/herstelt', () => {
  const hgMap = {
    h1: { id: 'h1', naam: 'Josse', actief: true },
    h2: { id: 'h2', naam: 'Lars', actief: true },
    h3: { id: 'h3', naam: 'Jesse', actief: true }
  };
  const soorten = [
    { id: 's1', naam: 'Rietbak', invoertype: 'seconden', actief: true },
    { id: 's2', naam: 'Glas', invoertype: 'seconden', actief: true }
  ];
  const tijden = [
    { id: 't1', soort_id: 's1', huisgenoot_id: 'h1', tienden: 50, aangemaakt_op: '2026-12-01T10:00:00Z' }, // eerste record (5,0s)
    { id: 't2', soort_id: 's1', huisgenoot_id: 'h2', tienden: 50, aangemaakt_op: '2026-12-01T11:00:00Z' }, // gelijk -> GEEN record!
    { id: 't3', soort_id: 's1', huisgenoot_id: 'h3', tienden: 55, aangemaakt_op: '2026-12-01T12:00:00Z' }, // langzamer -> geen record
    { id: 't4', soort_id: 's1', huisgenoot_id: 'h2', tienden: 38, aangemaakt_op: '2026-12-01T13:00:00Z' }  // nieuw record (3,8s)
  ];

  const feed = bak.berekenRecordFeed(tijden, soorten, hgMap, 20);
  assert.equal(feed.length, 2);
  assert.equal(feed[0].tijd_id, 't4'); // nieuwste bovenaan
  assert.equal(feed[0].is_eerste_record, false);
  assert.equal(feed[0].vorige_tienden, 50);
  assert.equal(feed[0].vorige_houder_naam, 'Josse');

  assert.equal(feed[1].tijd_id, 't1');
  assert.equal(feed[1].is_eerste_record, true);
  assert.equal(feed[1].vorige_tienden, null);

  // K4: verwijder het record t4 -> feed heeft alleen nog t1 en podium weer 5,0s
  const metVerwijderd = tijden.map((t) => t.id === 't4' ? { ...t, verwijderd_op: '2026-12-01T14:00:00Z' } : t);
  const feedNaDelete = bak.berekenRecordFeed(metVerwijderd, soorten, hgMap, 20);
  assert.equal(feedNaDelete.length, 1);
  assert.equal(feedNaDelete[0].tijd_id, 't1');
  assert.equal(bak.berekenPodium(metVerwijderd, 's1', ['h1', 'h2', 'h3'])[0].tienden, 50);

  // M4: verberg soort s1 -> feed verbergt s1-records; bij herstellen zijn ze terug
  const verborgenSoorten = [
    { id: 's1', naam: 'Rietbak', invoertype: 'seconden', actief: false },
    { id: 's2', naam: 'Glas', invoertype: 'seconden', actief: true }
  ];
  assert.equal(bak.berekenRecordFeed(tijden, verborgenSoorten, hgMap, 20).length, 0);
  assert.equal(bak.berekenRecordFeed(tijden, soorten, hgMap, 20).length, 2);
});

test('J7: mijn tijden toont beste tijd per soort en max 10 laatste tijden nieuwste bovenaan', () => {
  const soorten = [
    { id: 's1', naam: 'Rietbak', invoertype: 'seconden', actief: true },
    { id: 's2', naam: 'Ice fles', invoertype: 'minuten_seconden', actief: true }
  ];
  const tijden = [];
  for (let i = 1; i <= 12; i++) {
    tijden.push({
      id: 't' + i,
      soort_id: 's1',
      huisgenoot_id: 'h1',
      tienden: 50 - (i === 5 ? 15 : 0),
      aangemaakt_op: `2026-12-${String(i).padStart(2, '0')}T12:00:00Z`
    });
  }
  const ov = bak.getMijnTijdenOverzicht(tijden, soorten, 'h1', 10);
  assert.equal(ov.bestePerSoort[0].beste.tienden, 35);
  assert.equal(ov.bestePerSoort[1].beste, null);
  assert.equal(ov.laatsteTijden.length, 10);
  assert.equal(ov.laatsteTijden[0].id, 't12');
  assert.equal(ov.laatsteTijden[9].id, 't3');
});
