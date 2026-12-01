'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const r01Logic = require('../public/js/activiteit-kosten');
const monthlyClose = require('../api/monthly-close');

test('F2: 05:00-venster Europe/Amsterdam (04:59 nog kiesbaar, 05:00 niet meer)', () => {
  const act = { id: 'a1', titel: 'Huisavond', datum: '2026-12-12' };

  // Zelfde dag om 21:00 -> kiesbaar
  assert.equal(r01Logic.isActivityEligibleForTurf(act, new Date('2026-12-12T21:00:00+01:00')), true);

  // Volgende ochtend om 04:59 Amsterdam -> kiesbaar!
  assert.equal(r01Logic.isActivityEligibleForTurf(act, new Date('2026-12-13T04:59:00+01:00')), true);

  // Volgende ochtend om 05:00 Amsterdam -> NIET meer kiesbaar!
  assert.equal(r01Logic.isActivityEligibleForTurf(act, new Date('2026-12-13T05:00:00+01:00')), false);

  // Dag ervoor -> NIET kiesbaar
  assert.equal(r01Logic.isActivityEligibleForTurf(act, new Date('2026-12-11T23:59:00+01:00')), false);

  // Zomertijd (+02:00): 04:59 CEST = 02:59 UTC -> kiesbaar; 05:00 CEST = 03:00 UTC -> niet meer
  const zomerAct = { id: 'a2', titel: 'Zomerborrel', datum: '2026-07-10' };
  assert.equal(r01Logic.isActivityEligibleForTurf(zomerAct, new Date('2026-07-11T02:59:00Z')), true);
  assert.equal(r01Logic.isActivityEligibleForTurf(zomerAct, new Date('2026-07-11T03:00:00Z')), false);
});

test('F4: kostenverdeling in centen klopt altijd tot op de cent (afronding en restverdeling)', () => {
  // 100 centen / 3 deelnemers -> 34, 33, 33 (som = 100)
  const split1 = r01Logic.splitActivityCostCents(100, ['h1', 'h2', 'h3']);
  assert.deepEqual(split1.map((x) => x.centen), [34, 33, 33]);
  assert.equal(split1.reduce((s, x) => s + x.centen, 0), 100);

  // 4 biertjes x 52 cent = 208 cent / 3 deelnemers -> 70, 69, 69 (som = 208)
  const split2 = r01Logic.splitActivityCostCents(4 * 52, ['h1', 'h2', 'h3']);
  assert.deepEqual(split2.map((x) => x.centen), [70, 69, 69]);
  assert.equal(split2.reduce((s, x) => s + x.centen, 0), 208);

  // 1 cent / 4 deelnemers -> 1, 0, 0, 0 (som = 1)
  const split3 = r01Logic.splitActivityCostCents(1, ['h1', 'h2', 'h3', 'h4']);
  assert.deepEqual(split3.map((x) => x.centen), [1, 0, 0, 0]);
  assert.equal(split3.reduce((s, x) => s + x.centen, 0), 1);

  // 0 centen of 0 deelnemers -> lege lijst
  assert.deepEqual(r01Logic.splitActivityCostCents(0, ['h1', 'h2']), []);
  assert.deepEqual(r01Logic.splitActivityCostCents(208, []), []);
});

test('F4: 0 Ja-antwoorden valt terug op alle genodigden (en anders alle actieve huisgenoten)', () => {
  const withJa = r01Logic.resolveActivityParticipants(['h1', 'h2'], ['h1', 'h2', 'h3'], ['h1', 'h2', 'h3', 'h4']);
  assert.deepEqual(withJa, ['h1', 'h2']);

  const zeroJa = r01Logic.resolveActivityParticipants([], ['h1', 'h2', 'h3'], ['h1', 'h2', 'h3', 'h4']);
  assert.deepEqual(zeroJa, ['h1', 'h2', 'h3']);

  const zeroBoth = r01Logic.resolveActivityParticipants([], [], ['h1', 'h2', 'h3', 'h4']);
  assert.deepEqual(zeroBoth, ['h1', 'h2', 'h3', 'h4']);
});

test('F5: fiscus-mail en persoonlijke maandmail vermelden huisactiviteiten apart en tellen op in totaal', () => {
  const overzicht = {
    jaar: 2026,
    maand: 12,
    maand_sleutel: '2026-12',
    totaal_aantal: 6,
    totaal_centen: 312,
    wbw_tekst: 'Josse € 1,91 (2x Bier + huisactiviteiten: Huisavond (4 biertjes gedeeld, jouw deel € 0,87))',
    groepsapp_tekst: '- Josse: € 1,91'
  };
  const regel = {
    huisgenoot_id: 'h1',
    huisgenoot_naam: 'Josse',
    totaal_aantal: 2,
    totaal_centen: 191,
    per_product: [{ product_naam: 'Bier', aantal: 2, totaal_centen: 104 }],
    activiteiten_detail: [{
      activiteit_id: 'a1',
      titel: 'Huisavond',
      datum: '2026-12-12',
      totaal_aantal: 4,
      totaal_centen: 208,
      deelnemers_aantal: 3,
      mijn_centen: 87
    }]
  };

  const fiscusMail = monthlyClose._internal.buildEmailContent(overzicht, [regel]);
  assert.ok(fiscusMail.html.includes('Huisactiviteiten: Huisavond: 4 biertjes gedeeld'));
  assert.ok(fiscusMail.html.includes('€ 1,91'));

  const personalMail = monthlyClose._internal.buildPersonalEmailContent(overzicht, regel, { totaal_aantal: 2, totaal_centen: 191 });
  assert.ok(personalMail.plainText.includes('Huisactiviteiten (gedeelde biertjes):'));
  assert.ok(personalMail.plainText.includes('Huisavond (2026-12-12): 4 biertjes gedeeld, jouw deel € 0,87'));
  assert.ok(personalMail.html.includes('Huisavond'));
  assert.ok(personalMail.html.includes('€ 0,87'));
});
