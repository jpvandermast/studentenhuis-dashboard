'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const anyLogic = require('../public/js/anytimers-logica');

test('I1/I4/I5/I8: mijn anytimers groepeert per persoon (>0), toont ingezet en negeert afgerond', () => {
  const hgMap = {
    h1: { id: 'h1', naam: 'Josse', kleur: '#4CAF72', volgorde: 5, actief: true },
    h2: { id: 'h2', naam: 'Lars', kleur: '#C98A3A', volgorde: 2, actief: true },
    h3: { id: 'h3', naam: 'Jesse', kleur: '#D96B27', volgorde: 1, actief: true }
  };
  const list = [
    { id: 'a1', houder_id: 'h1', op_id: 'h2', status: 'beschikbaar', aangemaakt_op: '2026-12-01T10:00:00Z' },
    { id: 'a2', houder_id: 'h1', op_id: 'h2', status: 'beschikbaar', reden: 'pokeren', aangemaakt_op: '2026-12-01T11:00:00Z' },
    { id: 'a3', houder_id: 'h1', op_id: 'h3', status: 'ingezet', ingezet_op: '2026-12-02T12:00:00Z', aangemaakt_op: '2026-12-01T09:00:00Z' },
    { id: 'a4', houder_id: 'h1', op_id: 'h3', status: 'afgerond', afgerond_op: '2026-12-02T13:00:00Z', aangemaakt_op: '2026-12-01T08:00:00Z' },
    // Anytimers die iemand anders op mij heeft horen NIET in Mijn anytimers (I1 / Niet doen)
    { id: 'a5', houder_id: 'h2', op_id: 'h1', status: 'beschikbaar', aangemaakt_op: '2026-12-01T10:00:00Z' }
  ];

  const res = anyLogic.berekenMijnAnytimers(list, 'h1', hgMap);
  assert.equal(res.beschikbaarPerPersoon.length, 1);
  assert.equal(res.beschikbaarPerPersoon[0].op_naam, 'Lars');
  assert.equal(res.beschikbaarPerPersoon[0].aantal, 2);

  assert.equal(res.ingezetLijst.length, 1);
  assert.equal(res.ingezetLijst[0].id, 'a3');
  assert.equal(res.ingezetLijst[0].op_naam, 'Jesse');
});

test('I2/I3/I4/I5/I6: validatieregels anytimers (niet op jezelf, alleen houder of admin, statusregels)', () => {
  // Niet op jezelf
  assert.equal(anyLogic.valideerAnytimerActie('toevoegen', {
    actorId: 'h1', houderId: 'h1', opId: 'h1', opActief: true
  }).ok, false);

  // Niet voor een ander toevoegen als niet-admin
  assert.equal(anyLogic.valideerAnytimerActie('toevoegen', {
    actorId: 'h2', houderId: 'h1', opId: 'h3', opActief: true, isAdmin: false
  }).ok, false);

  // Reden max 60 tekens
  assert.equal(anyLogic.valideerAnytimerActie('toevoegen', {
    actorId: 'h1', houderId: 'h1', opId: 'h2', opActief: true, reden: 'x'.repeat(61)
  }).ok, false);
  assert.equal(anyLogic.valideerAnytimerActie('toevoegen', {
    actorId: 'h1', houderId: 'h1', opId: 'h2', opActief: true, reden: 'gewonnen met pokeren'
  }).ok, true);

  // Alleen houder of admin mag verwijderen/inzetten/afronden/annuleren
  const beschikbare = { id: 'a1', houder_id: 'h1', status: 'beschikbaar' };
  const ingezette = { id: 'a2', houder_id: 'h1', status: 'ingezet' };

  assert.equal(anyLogic.valideerAnytimerActie('verwijderen', { actorId: 'h2', anytimer: beschikbare }).ok, false);
  assert.equal(anyLogic.valideerAnytimerActie('verwijderen', { actorId: 'h1', anytimer: beschikbare }).ok, true);
  assert.equal(anyLogic.valideerAnytimerActie('verwijderen', { isAdmin: true, anytimer: beschikbare }).ok, true);
  assert.equal(anyLogic.valideerAnytimerActie('verwijderen', { actorId: 'h1', anytimer: ingezette }).ok, false);

  assert.equal(anyLogic.valideerAnytimerActie('inzetten', { actorId: 'h1', anytimer: beschikbare }).ok, true);
  assert.equal(anyLogic.valideerAnytimerActie('afronden', { actorId: 'h1', anytimer: ingezette }).ok, true);
  assert.equal(anyLogic.valideerAnytimerActie('annuleren', { actorId: 'h1', anytimer: ingezette }).ok, true);
  assert.equal(anyLogic.valideerAnytimerActie('afronden', { actorId: 'h2', anytimer: ingezette }).ok, false);
});

test('L3/M1 (omgedraaid in r03 A1/A8): huis-matrix heeft diagonaal null, kolom=houder, rij=op', () => {
  const hgs = [
    { id: 'h1', naam: 'Jesse', volgorde: 1 },
    { id: 'h2', naam: 'Lars', volgorde: 2 }
  ];
  const anytimers = [
    { id: 'a1', houder_id: 'h1', op_id: 'h2', status: 'beschikbaar' },
    { id: 'a2', houder_id: 'h1', op_id: 'h2', status: 'ingezet' },
    { id: 'a3', houder_id: 'h1', op_id: 'h2', status: 'afgerond' }
  ];
  const matrix = anyLogic.berekenHuisMatrix(anytimers, hgs);
  assert.equal(matrix.rows[0].op.id, 'h1');
  assert.equal(matrix.rows[0].cells[0].isSelf, true);
  assert.equal(matrix.rows[0].cells[0].aantal, null);
  assert.equal(matrix.rows[0].cells[1].aantal, 0);
  assert.equal(matrix.rows[1].op.id, 'h2');
  assert.equal(matrix.rows[1].cells[0].houder_id, 'h1');
  assert.equal(matrix.rows[1].cells[0].aantal, 1);
});

test('F4: berekenOpMij telt per houder alleen beschikbare anytimers op mij', () => {
  const hgMap = {
    h1: { id: 'h1', naam: 'Josse', volgorde: 5 },
    h2: { id: 'h2', naam: 'Lars', volgorde: 2 },
    h3: { id: 'h3', naam: 'Jesse', volgorde: 1 }
  };
  const list = [
    { houder_id: 'h2', op_id: 'h1', status: 'beschikbaar' },
    { houder_id: 'h2', op_id: 'h1', status: 'beschikbaar' },
    { houder_id: 'h3', op_id: 'h1', status: 'beschikbaar' },
    { houder_id: 'h3', op_id: 'h1', status: 'ingezet' },
    { houder_id: 'h3', op_id: 'h1', status: 'afgerond' },
    { houder_id: 'h1', op_id: 'h2', status: 'beschikbaar' }
  ];
  const res = anyLogic.berekenOpMij(list, 'h1', hgMap);
  assert.deepEqual(res.map(g => [g.houder_naam, g.aantal]), [['Jesse', 1], ['Lars', 2]]);
  assert.deepEqual(anyLogic.berekenOpMij(list, null, hgMap), []);
});
