'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pk = require('../public/js/product-keuze');

function makeFakeTimers() {
  let nextId = 1;
  let nowMs = 100000;
  const tasks = new Map();
  return {
    now: () => nowMs,
    schedule: (fn, delay) => {
      const id = nextId++;
      tasks.set(id, { fn, runAt: nowMs + delay });
      return id;
    },
    clear: (id) => {
      tasks.delete(id);
    },
    advance: (ms) => {
      nowMs += ms;
      for (const [id, t] of Array.from(tasks.entries())) {
        if (t.runAt <= nowMs) {
          tasks.delete(id);
          t.fn();
        }
      }
    },
    pendingCount: () => tasks.size
  };
}

test('C3/C5: productkeuze werkt met 2, 3 en 5 actieve producten en kiest standaardproduct', () => {
  const p2 = [
    { id: 'p1', naam: 'Bier', is_standaard: true },
    { id: 'p2', naam: 'Apple Bandit', is_standaard: false }
  ];
  const p3 = [...p2, { id: 'p3', naam: 'Radler', is_standaard: false }];
  const p5 = [
    ...p3,
    { id: 'p4', naam: 'Desperados', is_standaard: false },
    { id: 'p5', naam: 'Wijn', is_standaard: false }
  ];

  for (const list of [p2, p3, p5]) {
    const sel = pk.createProductSelector({ resetMs: 12000 });
    assert.equal(sel.ensureSelected(list).id, 'p1');
    const last = list[list.length - 1];
    assert.equal(sel.select(list, last.id).id, last.id);
    assert.equal(sel.getSelectedId(), last.id);
    sel.clearTimer();
  }
});

test('C4/C5: niet-standaard product springt na 12000 ms automatisch terug en verlengt bij turven', () => {
  const producten = [
    { id: 'bier', naam: 'Bier', is_standaard: true },
    { id: 'bandit', naam: 'Apple Bandit', is_standaard: false }
  ];
  const clock = makeFakeTimers();
  let resetCalls = 0;
  let resetTo = null;

  const sel = pk.createProductSelector({
    resetMs: 12000,
    scheduleFn: clock.schedule,
    clearFn: clock.clear,
    nowFn: clock.now,
    onReset: (prod) => {
      resetCalls++;
      resetTo = prod ? prod.id : null;
    }
  });

  assert.equal(sel.ensureSelected(producten).id, 'bier');
  assert.equal(sel.getResetInfo(producten).showReset, false);

  sel.select(producten, 'bandit');
  assert.equal(sel.getSelectedId(), 'bandit');
  assert.equal(sel.getResetInfo(producten).showReset, true);
  assert.equal(clock.pendingCount(), 1);

  // Na 8 seconden turven we -> timer wordt verlengd met weer 12 seconden
  clock.advance(8000);
  assert.equal(sel.getSelectedId(), 'bandit');
  sel.extendResetIfNonDefault(producten);
  assert.equal(resetCalls, 0);

  // Nog 5 seconden (totaal 13s na eerste klik, maar pas 5s na verlenging) -> nog steeds Bandit
  clock.advance(5000);
  assert.equal(sel.getSelectedId(), 'bandit');
  assert.equal(resetCalls, 0);

  // Nog 7 seconden (12s na verlenging) -> automatisch terug naar Bier
  clock.advance(7000);
  assert.equal(resetCalls, 1);
  assert.equal(resetTo, 'bier');
  assert.equal(sel.getSelectedId(), 'bier');
});

test('C3/C5: nieuw toegevoegd product is direct selecteerbaar en verdwenen product valt terug op standaard', () => {
  const initial = [
    { id: 'bier', naam: 'Bier', is_standaard: true },
    { id: 'bandit', naam: 'Apple Bandit', is_standaard: false }
  ];
  const withNew = [
    ...initial,
    { id: 'radler', naam: 'Radler 0.0', is_standaard: false }
  ];
  const clock = makeFakeTimers();
  const sel = pk.createProductSelector({
    resetMs: 12000,
    scheduleFn: clock.schedule,
    clearFn: clock.clear,
    nowFn: clock.now
  });

  // Nieuw product direct kiesbaar
  assert.equal(sel.select(withNew, 'radler').naam, 'Radler 0.0');
  assert.equal(sel.getSelectedId(), 'radler');

  // Als het geselecteerde product gedeactiveerd wordt, valt ensureSelected terug op standaard
  assert.equal(sel.ensureSelected(initial).id, 'bier');
  assert.equal(sel.getSelectedId(), 'bier');
});
