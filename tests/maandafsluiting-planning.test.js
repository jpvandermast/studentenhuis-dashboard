'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { getPreviousAmsterdamMonth } = require('../api/monthly-close')._internal;

test('maandafsluiting: op 1 januari 2027 kiezen Vercel Cron en de reserve december 2026', () => {
  for (const tijd of ['2027-01-01T01:00:00Z', '2027-01-01T01:59:59Z', '2027-01-01T07:00:00Z']) {
    assert.deepEqual(getPreviousAmsterdamMonth(new Date(tijd)), { year: 2026, month: 12 }, tijd);
  }
});

test('maandafsluiting: ook in zomertijd de vorige maand', () => {
  assert.deepEqual(getPreviousAmsterdamMonth(new Date('2027-07-01T01:00:00Z')), { year: 2027, month: 6 });
});

test('reserve-workflow maandafsluiting: alleen op planning, nooit bij push of met de hand', () => {
  const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'maandafsluiting.yml'), 'utf8');
  const triggers = yml.slice(yml.indexOf('\non:'), yml.indexOf('\njobs:'))
    .split('\n').filter((r) => !r.trim().startsWith('#')).join('\n');
  assert.match(triggers, /schedule:\s+- cron: '0 7 1 \* \*'/);
  assert.doesNotMatch(triggers, /push|pull_request|workflow_dispatch|workflow_run/);
  assert.match(yml, /--max-time 300/);
  assert.match(yml, /secrets\.CRON_SECRET/);
});
