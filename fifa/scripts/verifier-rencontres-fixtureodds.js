'use strict';
const assert = require('node:assert/strict');
const { normaliserFixture } = require('../lib/rencontres-fixtureodds');

const maintenant = Date.parse('2026-12-27T12:00:00Z');
const fixture = { id: 'fixture-1', home: 'Player A', away: 'Player B', startsAt: '2026-12-27T13:00:00Z' };

const fc26 = normaliserFixture(fixture, { name: 'EA Sports FC 26 5x5 Rush League' }, maintenant);
assert.equal(fc26.categorie, 'FC 26');
assert.equal(fc26.source, 'FixtureOdds / 1xBet');
assert.equal(fc26.statut, 'AVANT_MATCH');

const volta = normaliserFixture({ ...fixture, id: 'fixture-volta' }, { name: 'Champions Volta League 4x4' }, maintenant);
assert.equal(volta.categorie, 'VOLTA');

assert.equal(normaliserFixture(fixture, { name: 'English Premier League' }, maintenant), null,
  'les compétitions de football réel ne doivent pas apparaître dans la liste FIFA');
assert.equal(normaliserFixture(fixture, { name: 'Golden Race Virtual Football' }, maintenant), null,
  'les autres sports virtuels ne doivent pas apparaître dans la liste FIFA');
assert.equal(normaliserFixture({ ...fixture, startsAt: 'date-invalide' }, { name: 'FC 25' }, maintenant), null);
assert.equal(normaliserFixture({ ...fixture, startsAt: '2026-12-27T11:00:00Z' }, { name: 'FC 25' }, maintenant), null);
assert.equal(normaliserFixture({ ...fixture, away: '' }, { name: 'FC 25' }, maintenant), null);

process.stdout.write('FixtureOdds FIFA : 7 assertions réussies.\n');
