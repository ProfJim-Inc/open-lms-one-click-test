// The mock groups API must refuse what the real one refuses, or the journeys prove nothing.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { URLSearchParams } from 'node:url';
import { GROUP_FIXTURES, seedGroups } from '../../mock-api/groups-data.ts';
import {
  readGroupChanges,
  readGroupsQuery,
  readNewGroup,
  readPersonIds,
} from '../../mock-api/groups-input.ts';
import {
  addMembers,
  createGroup,
  deleteGroup,
  listGroups,
  listGroupsOf,
  listMembers,
  memberPositionIn,
  removeMembers,
  toGroup,
  updateGroup,
} from '../../mock-api/groups-rules.ts';
import { FIXTURES, seedPeople } from '../../mock-api/people-data.ts';

const NOW = '2026-12-01T10:00:00.000Z';
const NOBODY = '00000000-0000-4000-8000-000000000999';

function organisation() {
  const people = seedPeople();
  const groups = seedGroups(people);
  const one = (key) => groups.find((group) => group.id === GROUP_FIXTURES[key]);
  return { people, groups, one };
}
const refusal = (outcome) => (outcome.ok ? 'ok' : outcome.refused);
const paths = (read) => (read.ok ? [] : read.details.map((detail) => detail.path));

test('a name is taken whatever its case, but a group may keep its own', () => {
  const { groups } = organisation();
  assert.equal(refusal(createGroup(groups, { name: 'BOOK CLUB' }, NOW)), 'name_taken');
  assert.equal(
    refusal(updateGroup(groups, GROUP_FIXTURES.empty, { name: 'book club' }, NOW)),
    'name_taken',
  );
  assert.equal(
    refusal(updateGroup(groups, GROUP_FIXTURES.byHand, { name: 'Book Club' }, NOW)),
    'ok',
  );
});

test('the groups of one person, by name, with who holds them there', () => {
  const { groups } = organisation();
  const page = listGroupsOf(groups, FIXTURES.plain, { limit: 1 });
  assert.deepEqual(
    page.items.map(({ name, sources }) => [name, sources]),
    [['Book club', ['manual']]],
  );
  assert.notEqual(page.nextCursor, null, 'Engineering is on the next page');
});

test('a group a course enrols through is not deleted', () => {
  const { groups, one } = organisation();
  const group = one('byHand');
  group.inUse = true;
  assert.equal(deleteGroup(groups, group.id), 'in_use');
  assert.equal(groups.includes(group), true);
  assert.equal('inUse' in toGroup(group), false, 'the API has no such field');
});

test('a group a sync keeps is neither changed nor deleted by hand', () => {
  const { groups } = organisation();
  assert.equal(
    refusal(updateGroup(groups, GROUP_FIXTURES.synced, { name: 'Other' }, NOW)),
    'not_manual',
  );
  assert.equal(deleteGroup(groups, GROUP_FIXTURES.synced), 'not_manual');
  assert.equal(deleteGroup(groups, NOBODY), 'not_found');
  assert.equal(deleteGroup(groups, GROUP_FIXTURES.byHand), 'deleted');
  assert.equal(deleteGroup(groups, GROUP_FIXTURES.byHand), 'not_found');
});

test('adding says what became of each person', () => {
  const { people, one } = organisation();
  const asked = [FIXTURES.longName, FIXTURES.plain, FIXTURES.deactivated, NOBODY];
  assert.deepEqual(addMembers(one('byHand'), people, asked, NOW), {
    added: [FIXTURES.longName],
    alreadyMembers: [FIXTURES.plain],
    notAdded: [
      { personId: FIXTURES.deactivated, reason: 'deactivated' },
      { personId: NOBODY, reason: 'not_found' },
    ],
  });
});

test("removing ends only what was added by hand; a sync's hold stays", () => {
  const { one } = organisation();
  const synced = one('synced');
  const asked = [FIXTURES.twoSources, FIXTURES.invited, FIXTURES.longName];
  assert.deepEqual(removeMembers(synced, asked), {
    removed: [FIXTURES.invited],
    stillMembers: [{ personId: FIXTURES.twoSources, sources: ['scim'] }],
    notMembers: [FIXTURES.longName],
  });
  assert.equal(synced.members.length, 3);
});

test('members come a page at a time, each once, in name order', () => {
  const { people, one } = organisation();
  const seen = [];
  let after;
  do {
    const page = listMembers(one('large'), people, { limit: 50, after });
    seen.push(...page.items.map((member) => member.id));
    after = page.nextCursor === null ? undefined : memberPositionIn(people)(page.nextCursor);
  } while (after);
  assert.equal(seen.length, 120);
  assert.equal(new Set(seen).size, 120);
});

test('a members cursor holds only an id, and is refused once its person is gone', () => {
  const { people, one } = organisation();
  const { items, nextCursor } = listMembers(one('large'), people, { limit: 1 });
  assert.deepEqual(JSON.parse(Buffer.from(nextCursor, 'base64url')), [items[0].id]);
  const query = new URLSearchParams({ cursor: nextCursor });
  assert.deepEqual(paths(readGroupsQuery(query, memberPositionIn(people))), []);
  const without = people.filter((person) => person.id !== items[0].id);
  assert.deepEqual(paths(readGroupsQuery(query, memberPositionIn(without))), ['query.cursor']);
});

test('a search finds part of a name, in any case', () => {
  const { groups } = organisation();
  const page = listGroups(groups, { q: 'BOOK', limit: 25 });
  assert.deepEqual(
    page.items.map((group) => [group.name, group.memberCount]),
    [['Book club', 3]],
  );
});

test('input is refused with the path the real API names', () => {
  assert.deepEqual(paths(readNewGroup({ name: '  ' })), ['body.name']);
  assert.deepEqual(paths(readNewGroup({ description: 'x' })), ['body.name']);
  assert.deepEqual(paths(readNewGroup({ name: 'A', colour: 'red' })), ['body']);
  assert.deepEqual(paths(readGroupChanges({})), ['body']);
  assert.deepEqual(paths(readGroupChanges({ description: 'x'.repeat(2001) })), [
    'body.description',
  ]);
  assert.deepEqual(paths(readPersonIds({ personIds: [] })), ['body.personIds']);
  assert.deepEqual(paths(readPersonIds({ personIds: ['nope'] })), ['body.personIds']);
  assert.deepEqual(paths(readGroupsQuery(new URLSearchParams('q=&limit=101&cursor=x'))), [
    'query.q',
    'query.limit',
    'query.cursor',
  ]);
});

test('names are stored one way, and an empty description is none', () => {
  assert.deepEqual(readNewGroup({ name: '  Book   club ', description: '  ' }), {
    ok: true,
    value: { name: 'Book club', description: null },
  });
});
