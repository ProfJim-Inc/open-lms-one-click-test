// Placing and removing people in the mock tree must answer as the real API does
// (apps/api/src/routes/org-unit-members.ts), or the journeys prove nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seedTree, UNITS } from '../../mock-api/org-tree-data.ts';
import { changeMember } from '../../mock-api/org-tree-members.ts';
import { findUnit, listMembers } from '../../mock-api/org-tree-read.ts';
import { FIXTURES } from '../../mock-api/people-data.ts';
import { PEOPLE } from '../../mock-api/personas.ts';

const path = (unit, person) => `/org-units/${unit}/members/${person}`;
const ask = (tree, method, unit, person, caller = 'admin') =>
  changeMember(tree, PEOPLE[caller], method, path(unit, person));
const placesOf = (tree, unit, person) =>
  tree.members.filter((one) => one.unitId === unit && one.person.id === person);
const sourcesOf = (tree, unit, person) => placesOf(tree, unit, person).map(({ source }) => source);
const everyone = (tree, unit) => listMembers(tree, unit, { limit: 100, descendants: false }).items;

test('a person is placed by hand, once however often it is asked', () => {
  const tree = seedTree();
  const first = ask(tree, 'PUT', UNITS.web, FIXTURES.plain);
  const second = ask(tree, 'PUT', UNITS.web, FIXTURES.plain);
  assert.equal(first.status, 200);
  assert.deepEqual(second.body, first.body);
  assert.deepEqual(first.body.source, 'manual');
  assert.deepEqual(sourcesOf(tree, UNITS.web, FIXTURES.plain), ['manual']);
  assert.equal(findUnit(tree, 'all', UNITS.web).memberCount, 9);
});

test('a deactivated person is not placed, nor is anyone in a unit that is not there', () => {
  const tree = seedTree();
  assert.equal(ask(tree, 'PUT', UNITS.web, FIXTURES.deactivated).status, 409);
  assert.equal(ask(tree, 'PUT', UNITS.web, 'nobody').status, 404);
  assert.equal(ask(tree, 'PUT', 'gone', FIXTURES.plain).status, 404);
  assert.equal(findUnit(tree, 'all', UNITS.web).memberCount, 8);
});

test('removing takes only the place made by hand, and names what still keeps the person', () => {
  const tree = seedTree();
  const [both, byHand] = everyone(tree, UNITS.helpDesk).sort(
    (a, b) => b.memberships.length - a.memberships.length,
  );
  assert.deepEqual(ask(tree, 'DELETE', UNITS.helpDesk, byHand.id).body, { remainingSources: [] });
  assert.deepEqual(ask(tree, 'DELETE', UNITS.helpDesk, both.id).body, {
    remainingSources: ['scim'],
  });
  assert.deepEqual(sourcesOf(tree, UNITS.helpDesk, both.id), ['scim']);
  assert.deepEqual(sourcesOf(tree, UNITS.helpDesk, byHand.id), []);
});

test('a place only a sync made is not removed, and the answer names the sync', () => {
  const tree = seedTree();
  const [synced] = everyone(tree, UNITS.contractors);
  const answer = ask(tree, 'DELETE', UNITS.contractors, synced.id);
  assert.equal(answer.status, 409);
  assert.deepEqual(answer.body.error.details, [{ path: 'source', message: 'scim' }]);
  assert.equal(placesOf(tree, UNITS.contractors, synced.id).length, 1);
});

test('a person who is not in the unit cannot be removed from it', () => {
  const tree = seedTree();
  assert.equal(ask(tree, 'DELETE', UNITS.web, FIXTURES.plain).status, 404);
});

test('only someone who manages people across the organisation may place or remove', () => {
  for (const caller of ['manager', 'unit-manager', 'author', 'learner']) {
    const tree = seedTree();
    const [member] = everyone(tree, UNITS.engineering);
    assert.equal(ask(tree, 'PUT', UNITS.engineering, FIXTURES.plain, caller).status, 403);
    assert.equal(ask(tree, 'DELETE', UNITS.engineering, member.id, caller).status, 403);
    assert.equal(findUnit(tree, 'all', UNITS.engineering).memberCount, 3);
  }
  assert.equal(ask(seedTree(), 'PUT', UNITS.engineering, FIXTURES.plain, 'it-admin').status, 200);
});

test('another request is left to the other routes', () => {
  const tree = seedTree();
  assert.equal(changeMember(tree, PEOPLE.admin, 'GET', `/org-units/${UNITS.web}/members`), null);
  assert.equal(changeMember(tree, PEOPLE.admin, 'GET', path(UNITS.web, FIXTURES.plain)), null);
});

test('one team is large enough to need three pages of people', () => {
  assert.equal(findUnit(seedTree(), 'all', UNITS.helpDesk).memberCount, 64);
});
