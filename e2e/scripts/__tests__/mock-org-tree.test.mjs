// The mock organisation tree must refuse what the real API refuses, or the journeys prove nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { URL } from 'node:url';
import { createUnit, deleteUnit, updateUnit } from '../../mock-api/org-tree-change.ts';
import { seedTree, UNITS } from '../../mock-api/org-tree-data.ts';
import { changeManager } from '../../mock-api/org-tree-managers.ts';
import { findUnit, listHolders, listMembers, listUnits } from '../../mock-api/org-tree-read.ts';
import { route } from '../../mock-api/org-tree-routes.ts';
import { FIXTURES, seedPeople } from '../../mock-api/people-data.ts';
import { PEOPLE } from '../../mock-api/personas.ts';

const NOW = '2026-12-01T10:00:00.000Z';
const PAGE = { limit: 25 };
const names = (list) => list.items.map((unit) => unit.name);
const refusal = (outcome) => (outcome.ok ? null : outcome.refused);
const move = (tree, id, parentId) => refusal(updateUnit(tree, id, { parentId }, NOW));

test('the tree is large, and its top is one page', () => {
  const tree = seedTree();
  assert.ok(tree.units.size > 3000);
  const top = listUnits(tree, 'all', PAGE);
  assert.equal(top.nextCursor, null);
  assert.deepEqual(names(top).slice(0, 3), ['Contractors', 'Engineering', 'Facilities']);
});

test('a long group comes page by page, without gaps or repeats', () => {
  const tree = seedTree();
  const first = listUnits(tree, 'all', { ...PAGE, parentId: UNITS.operations });
  const second = listUnits(tree, 'all', {
    ...PAGE,
    parentId: UNITS.operations,
    cursor: first.nextCursor,
  });
  assert.equal(new Set([...names(first), ...names(second)]).size, 40);
  assert.equal(second.nextCursor, null);
});

test('a manager over one unit sees that part only, and nothing above it', () => {
  const tree = seedTree();
  const scope = [UNITS.platform];
  assert.deepEqual(names(listUnits(tree, scope, PAGE)), ['Platform']);
  assert.deepEqual(findUnit(tree, scope, UNITS.reliability).path, [
    { id: UNITS.platform, name: 'Platform' },
  ]);
  assert.equal(findUnit(tree, scope, UNITS.engineering), null);
  assert.equal(listUnits(tree, scope, { ...PAGE, parentId: UNITS.sales }), null);
  assert.deepEqual(names(listUnits(tree, scope, { ...PAGE, q: 'enterprise' })), []);
});

test('people are counted where they are placed, and listed below when asked', () => {
  const tree = seedTree();
  assert.equal(findUnit(tree, 'all', UNITS.sales).memberCount, 0);
  const below = listMembers(tree, UNITS.sales, { limit: 100, descendants: true });
  assert.equal(below.items.length, 23);
  assert.equal(listMembers(tree, UNITS.sales, { ...PAGE, descendants: false }).items.length, 0);
  assert.equal(listHolders(tree, UNITS.engineering, PAGE).items.length, 1);
});

test('a move is refused into itself, below itself, under a team as a division, or too deep', () => {
  const tree = seedTree();
  assert.equal(move(tree, UNITS.engineering, UNITS.engineering), 'inside_itself');
  assert.equal(move(tree, UNITS.engineering, UNITS.platform), 'inside_itself');
  assert.equal(move(tree, UNITS.platform, UNITS.web), 'division_under_team');
  assert.equal(move(tree, UNITS.sales, 'gone'), 'parent_not_found');
  assert.equal(move(tree, UNITS.contractors, null), 'synced');
  assert.equal(findUnit(tree, 'all', UNITS.deepest).path.length, 13);
  assert.equal(move(tree, UNITS.engineering, UNITS.deepest), 'too_deep');
  assert.equal(move(tree, UNITS.web, UNITS.deepest), null);
});

test('a name is taken only in the same place, whatever its case', () => {
  const tree = seedTree();
  assert.equal(
    refusal(updateUnit(tree, UNITS.midMarket, { name: 'ENTERPRISE' }, NOW)),
    'name_taken',
  );
  assert.equal(refusal(updateUnit(tree, UNITS.web, { name: 'Enterprise' }, NOW)), null);
  assert.equal(refusal(createUnit(tree, { name: 'sales', kind: 'team' }, NOW)), 'name_taken');
  assert.equal(refusal(createUnit(tree, { name: 'Legal', kind: 'team' }, NOW)), null);
});

test('a unit is deleted only when nothing is in it', () => {
  const tree = seedTree();
  assert.deepEqual(deleteUnit(tree, UNITS.engineering).inUse, {
    children: 2,
    members: 3,
    roles: 1,
    mappings: 0,
    rules: 0,
  });
  assert.equal(refusal(deleteUnit(tree, UNITS.contractors)), 'synced');
  assert.equal(deleteUnit(tree, UNITS.facilities).ok, true);
  assert.equal(refusal(deleteUnit(tree, UNITS.facilities)), 'not_found');
});

test('a course rule or a sign-in mapping over a unit keeps it, and the refusal names each', () => {
  const url = new URL(`http://mock/org-units/${UNITS.facilities}`);
  const asked = (usedBy) => ({ method: 'DELETE', url, body: {}, usedBy: () => usedBy });
  const paths = (usedBy) =>
    route(seedTree(), PEOPLE.admin, asked(usedBy)).body?.error.details.map(({ path }) => path);
  assert.deepEqual(paths({ mappings: 0, rules: 2 }), ['rules']);
  assert.deepEqual(paths({ mappings: 1, rules: 0 }), ['mappings']);
  assert.deepEqual(paths({ mappings: 1, rules: 1 }), ['mappings', 'rules']);
  assert.equal(paths({ mappings: 0, rules: 0 }), undefined);
});

test('a tree that would be too deep is refused with the limit named, as the API names it', () => {
  const url = new URL(`http://mock/org-units/${UNITS.engineering}`);
  const asked = { method: 'PATCH', url, body: { parentId: UNITS.deepest } };
  const answer = route(seedTree(), PEOPLE.admin, asked);
  assert.equal(answer.status, 409);
  assert.deepEqual(answer.body.error.details, [{ path: 'depth', message: '16' }]);
});

const managerOf = (unitId, personId) => `/org-units/${unitId}/roles/manager/people/${personId}`;
/** One change to who manages Web, in an organisation whose people a test may have edited. */
const change = (scene, method, personId) =>
  changeManager(
    { tree: scene.tree, people: scene.people, caller: PEOPLE[scene.caller] },
    method,
    managerOf(UNITS.web, personId),
  ).status;
const organisation = (caller) => ({ tree: seedTree(), people: seedPeople(), caller });
const personIn = (scene, id) => scene.people.find((person) => person.id === id);
// Who asks, whose role over the unit they change, and the status of the answer to each method.
const WHO_MAY_CHANGE = [
  ['it-admin', 'it-admin', 200],
  ['it-admin', 'admin', 200],
  ['admin', 'admin', 200],
  ['admin', 'manager', 200],
  ['admin', 'learner', 200],
  ['admin', 'it-admin', 403],
  ['manager', 'learner', 403],
  ['author', 'learner', 403],
  ['learner', 'learner', 403],
];

for (const [caller, target, status] of WHO_MAY_CHANGE) {
  test(`the manager role over a unit, changed by ${caller} for ${target}: ${status}`, () => {
    const scene = organisation(caller);
    assert.equal(change(scene, 'PUT', PEOPLE[target].id), status);
    const held = scene.tree.holders.some(({ person }) => person.id === PEOPLE[target].id);
    assert.equal(held, status === 200);
    assert.equal(change(scene, 'DELETE', PEOPLE[target].id), status);
  });
}

test('a deactivated person is not made a manager, and one who is not listed is not found', () => {
  const scene = organisation('admin');
  assert.equal(change(scene, 'PUT', FIXTURES.deactivated), 403);
  assert.equal(change(scene, 'PUT', '22222222-2222-4222-8222-000000000011'), 409);
  assert.equal(change(scene, 'PUT', '33333333-3333-4333-8333-000000000001'), 404);
});

// The people as a test left them, not as the organisation started: what the real API reads.
test('a person deactivated since the start is not made a manager', () => {
  const scene = organisation('admin');
  personIn(scene, FIXTURES.plain).status = 'deactivated';
  assert.equal(change(scene, 'PUT', FIXTURES.plain), 409);
  const managesWeb = ({ unitId, person }) => unitId === UNITS.web && person.id === FIXTURES.plain;
  assert.equal(scene.tree.holders.some(managesWeb), false);
});

test('a person made an IT admin since the start is above an admin, and not above an IT admin', () => {
  const promoted = (caller) => {
    const scene = organisation(caller);
    personIn(scene, FIXTURES.plain).roles = [{ role: 'it_admin', sources: ['manual'] }];
    return scene;
  };
  assert.equal(change(promoted('admin'), 'PUT', FIXTURES.plain), 403);
  assert.equal(change(promoted('admin'), 'DELETE', FIXTURES.plain), 403);
  assert.equal(change(promoted('it-admin'), 'PUT', FIXTURES.plain), 200);
});

test('an IT admin who lost the role since the start can be changed by an admin', () => {
  const scene = organisation('admin');
  personIn(scene, PEOPLE['it-admin'].id).roles = [];
  assert.equal(change(scene, 'PUT', PEOPLE['it-admin'].id), 200);
});

test('a person removed since the start is not found', () => {
  const scene = organisation('admin');
  scene.people = scene.people.filter((person) => person.id !== FIXTURES.plain);
  assert.equal(change(scene, 'PUT', FIXTURES.plain), 404);
});
