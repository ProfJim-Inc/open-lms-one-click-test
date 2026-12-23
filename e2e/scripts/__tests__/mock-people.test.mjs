// The mock people API must refuse what the real one refuses, or the journeys prove nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { URLSearchParams } from 'node:url';
import { readChanges, readNewPerson, readQuery } from '../../mock-api/people-input.ts';
import {
  createPerson,
  deactivatePerson,
  encodeCursor,
  giveRole,
  listPeople,
  reactivatePerson,
  removeRole,
  updatePerson,
} from '../../mock-api/people-rules.ts';

const NOW = '2026-12-01T10:00:00.000Z';
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const held = (role, ...sources) => ({ role, sources: sources.length > 0 ? sources : ['manual'] });

function person(n, name, overrides = {}) {
  return {
    id: id(n),
    email: `${name.toLowerCase()}@example.org`,
    displayName: name,
    status: 'active',
    hasSignedIn: true,
    source: 'manual',
    roles: [],
    createdAt: NOW,
    updatedAt: NOW,
    deactivatedAt: null,
    ...overrides,
  };
}

const IT = id(1);
const ADMIN = id(2);
const MANAGER = id(3);
const PLAIN = id(4);
const INVITED = id(5);

function organisation() {
  return [
    person(1, 'Ita', { roles: [held('it_admin')] }),
    person(2, 'Ada', { roles: [held('admin')] }),
    person(3, 'Mona', { roles: [held('manager')] }),
    person(4, 'Pat'),
    person(5, 'Ines', { status: 'invited', hasSignedIn: false }),
  ];
}

const scene = (people, actorId, permission = 'people.manage') => ({
  people,
  actorId,
  permission,
  now: NOW,
});
const roles = (people, actorId) => scene(people, actorId, 'roles.manage');
const refusal = (outcome) => (outcome.ok ? 'ok' : outcome.refused);
const rolesOf = (outcome) => outcome.person.roles;

test('a caller without the permission is refused before anything is looked up', () => {
  const people = organisation();
  assert.equal(refusal(deactivatePerson(scene(people, MANAGER), id(99))), 'not_allowed');
});

test('a caller deactivated meanwhile is refused', () => {
  const people = organisation();
  people[1].status = 'deactivated';
  assert.equal(refusal(deactivatePerson(scene(people, ADMIN), PLAIN)), 'not_allowed');
});

test('a person who is not there is not found', () => {
  assert.equal(refusal(deactivatePerson(scene(organisation(), ADMIN), id(99))), 'not_found');
});

test('an admin cannot change an IT admin', () => {
  assert.equal(refusal(deactivatePerson(scene(organisation(), ADMIN), IT)), 'above_actor');
});

test('nobody deactivates themself', () => {
  assert.equal(refusal(deactivatePerson(scene(organisation(), ADMIN), ADMIN)), 'self');
});

test('deactivating twice changes nothing and is not an error', () => {
  const people = organisation();
  deactivatePerson(scene(people, ADMIN), PLAIN);
  const again = deactivatePerson(scene(people, ADMIN), PLAIN);
  assert.equal(again.person.status, 'deactivated');
});

test('reactivating returns a person who never signed in to invited', () => {
  const people = organisation();
  deactivatePerson(scene(people, ADMIN), INVITED);
  assert.equal(reactivatePerson(scene(people, ADMIN), INVITED).person.status, 'invited');
});

test('reactivating returns a person who had signed in to active', () => {
  const people = organisation();
  deactivatePerson(scene(people, ADMIN), PLAIN);
  assert.equal(reactivatePerson(scene(people, ADMIN), PLAIN).person.status, 'active');
});

test('an admin cannot give the IT admin role', () => {
  assert.equal(
    refusal(giveRole(roles(organisation(), ADMIN), PLAIN, 'it_admin')),
    'role_above_actor',
  );
});

test('giving a role adds it by hand, once', () => {
  const people = organisation();
  giveRole(roles(people, ADMIN), PLAIN, 'author');
  assert.deepEqual(rolesOf(giveRole(roles(people, ADMIN), PLAIN, 'author')), [held('author')]);
});

// Who asks, the role, and the answer for a person who was deactivated.
const TO_DEACTIVATED = [
  [IT, 'it_admin', 'deactivated'],
  [IT, 'admin', 'deactivated'],
  [IT, 'author', 'deactivated'],
  [IT, 'manager', 'deactivated'],
  [ADMIN, 'admin', 'deactivated'],
  [ADMIN, 'author', 'deactivated'],
  [ADMIN, 'manager', 'deactivated'],
  // A role above the caller is said first, as the real API does.
  [ADMIN, 'it_admin', 'role_above_actor'],
  [MANAGER, 'author', 'not_allowed'],
];

for (const [actor, role, answer] of TO_DEACTIVATED) {
  test(`giving ${role} to a deactivated person, asked by ${actor.slice(-1)}: ${answer}`, () => {
    const people = organisation();
    people[3].status = 'deactivated';
    assert.equal(refusal(giveRole(roles(people, actor), PLAIN, role)), answer);
    assert.deepEqual(people[3].roles, []);
  });
}

test('a role is still taken away from a deactivated person', () => {
  const people = organisation();
  people[2].status = 'deactivated';
  assert.deepEqual(rolesOf(removeRole(roles(people, ADMIN), MANAGER, 'manager')), []);
});

test('removing your own last role that manages roles is refused', () => {
  assert.equal(refusal(removeRole(roles(organisation(), ADMIN), ADMIN, 'admin')), 'own_admin_role');
});

test('the last active IT admin cannot give the role up', () => {
  const people = organisation();
  giveRole(roles(people, IT), IT, 'admin');
  assert.equal(refusal(removeRole(roles(people, IT), IT, 'it_admin')), 'last_holder');
});

test('an IT admin can give the role up when another active one remains', () => {
  const people = organisation();
  giveRole(roles(people, IT), IT, 'admin');
  giveRole(roles(people, IT), PLAIN, 'it_admin');
  assert.equal(refusal(removeRole(roles(people, IT), IT, 'it_admin')), 'ok');
});

test('removing a role another source also gives leaves it held by that source', () => {
  const people = organisation();
  people[3].roles = [held('author', 'manual', 'scim')];
  assert.deepEqual(rolesOf(removeRole(roles(people, ADMIN), PLAIN, 'author')), [
    held('author', 'scim'),
  ]);
});

test('removing a role that was not given by hand changes nothing', () => {
  const people = organisation();
  people[3].roles = [held('author', 'bootstrap')];
  assert.deepEqual(rolesOf(removeRole(roles(people, ADMIN), PLAIN, 'author')), [
    held('author', 'bootstrap'),
  ]);
});

test('an email already used cannot be added', () => {
  const given = { email: 'pat@example.org', displayName: 'Other Pat' };
  assert.equal(refusal(createPerson(scene(organisation(), ADMIN), given)), 'email_taken');
});

test('a new person starts as invited, with no roles', () => {
  const given = { email: 'new@example.org', displayName: 'New Person' };
  const { person: added } = createPerson(scene(organisation(), ADMIN), given);
  assert.deepEqual([added.status, added.hasSignedIn, added.roles], ['invited', false, []]);
});

test('the email of a person who has signed in is fixed', () => {
  const change = { email: 'pat.new@example.org' };
  assert.equal(refusal(updatePerson(scene(organisation(), ADMIN), PLAIN, change)), 'email_fixed');
});

test('sending the same email back is not a change', () => {
  const change = { email: 'pat@example.org', displayName: 'Pat' };
  assert.equal(refusal(updatePerson(scene(organisation(), ADMIN), PLAIN, change)), 'ok');
});

test('the email of an invited person can be corrected, but not to one in use', () => {
  const people = organisation();
  const taken = updatePerson(scene(people, ADMIN), INVITED, { email: 'pat@example.org' });
  const free = updatePerson(scene(people, ADMIN), INVITED, { email: 'ines.b@example.org' });
  assert.deepEqual([refusal(taken), free.person.email], ['email_taken', 'ines.b@example.org']);
});

test('the list is in name order, in pages that neither repeat nor skip', () => {
  const people = organisation();
  const first = listPeople(people, { limit: 2 });
  const after = readQuery(new URLSearchParams({ cursor: first.nextCursor })).value.after;
  const second = listPeople(people, { limit: 2, after });
  const names = [...first.items, ...second.items].map((item) => item.displayName);
  assert.deepEqual(names, ['Ada', 'Ines', 'Ita', 'Mona']);
});

test('the last page hands out no cursor', () => {
  assert.equal(listPeople(organisation(), { limit: 5 }).nextCursor, null);
});

test('search looks in the name and the email, in any capitals', () => {
  const found = listPeople(organisation(), { limit: 50, q: 'PAT@' });
  assert.deepEqual(
    found.items.map((item) => item.displayName),
    ['Pat'],
  );
});

test('the status and role filters narrow the list', () => {
  const people = organisation();
  const invited = listPeople(people, { limit: 50, status: 'invited' }).items;
  const managers = listPeople(people, { limit: 50, role: 'manager' }).items;
  assert.deepEqual([invited.length, managers[0].displayName], [1, 'Mona']);
});

test('a cursor the list did not hand out is named as the fault', () => {
  const read = readQuery(new URLSearchParams({ cursor: 'not-a-cursor' }));
  assert.deepEqual(
    read.details.map((detail) => detail.path),
    ['query.cursor'],
  );
});

test('a cursor of the right shape is accepted', () => {
  const cursor = encodeCursor({ sortName: 'pat', id: PLAIN });
  assert.equal(readQuery(new URLSearchParams({ cursor })).ok, true);
});

test('an unknown status, role or page size is refused by name', () => {
  const read = readQuery(new URLSearchParams({ status: 'gone', role: 'owner', limit: '500' }));
  assert.deepEqual(read.details.map((detail) => detail.path).sort(), [
    'query.limit',
    'query.role',
    'query.status',
  ]);
});

test('a new person needs a real email and a name, each named when missing', () => {
  const read = readNewPerson({ email: 'nope', displayName: '  ' });
  assert.deepEqual(
    read.details.map((detail) => detail.path),
    ['body.email', 'body.displayName'],
  );
});

test('a new person is read with the email in lower case and the name trimmed', () => {
  const read = readNewPerson({ email: ' New@Example.org ', displayName: ' New Person ' });
  assert.deepEqual(read.value, { email: 'new@example.org', displayName: 'New Person' });
});

test('a field the API does not know is refused', () => {
  assert.equal(
    readNewPerson({ email: 'a@example.org', displayName: 'A', role: 'admin' }).ok,
    false,
  );
});

test('a change needs at least one field', () => {
  assert.equal(readChanges({}).ok, false);
});
