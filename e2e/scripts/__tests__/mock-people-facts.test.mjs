// What the mock people list says about each person must fit the contract, and stay the same.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seedTree, UNITS } from '../../mock-api/org-tree-data.ts';
import { FIXTURES, seedPeople } from '../../mock-api/people-data.ts';
import { listed } from '../../mock-api/people-teams.ts';

const tree = seedTree();
const read = (units = 'all') => seedPeople().map((person) => listed(tree, units, person));
const one = (id) => read().find((person) => person.id === id);

test('several teams are the first three by name, with how many there are', () => {
  const { items, total } = one(FIXTURES.twoSources).teams;
  assert.deepEqual(
    items.map(({ name }) => name),
    ['Facilities', 'Finance', 'Sales'],
  );
  assert.equal(total, 5);
});

test('a person may be in no team, and may never have learned', () => {
  assert.deepEqual(one(FIXTURES.plain).teams, { items: [], total: 0 });
  assert.equal(one(FIXTURES.longName).learning.lastActiveAt, null);
});

test('nobody has done more courses than they have', () => {
  for (const { learning } of read()) {
    assert.ok(learning.done <= learning.given);
  }
});

test('a caller sees only the teams inside their own units', () => {
  const person = read([UNITS.support]).find(({ id }) => id === FIXTURES.twoSources);
  assert.deepEqual(person.teams, { items: [{ id: UNITS.support, name: 'Support' }], total: 1 });
});
