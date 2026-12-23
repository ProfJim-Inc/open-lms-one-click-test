// The mock sign-in settings API must answer as the real one does, or the journeys prove nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINEERING, seedSignIn } from '../../mock-api/sign-in-data.ts';
import {
  addMapping,
  changeMapping,
  issueToken,
  listMappings,
  listTokens,
  removeMapping,
  revokeToken,
} from '../../mock-api/sign-in-rules.ts';

const NOW = '2026-12-22T10:00:00.000Z';
const NOBODY = '00000000-0000-4000-8000-000000000999';
const code = (answer) => answer.body?.error?.code ?? answer.status;
const paths = (answer) => (answer.body?.error?.details ?? []).map((detail) => detail.path);

test('the mappings are listed by group, each in the shape the contract promises', () => {
  const state = seedSignIn();
  const { items } = listMappings(state).body;
  const groups = items.map((item) => item.groupPath);
  assert.deepEqual(
    groups,
    groups.toSorted((a, b) => a.localeCompare(b)),
  );
  assert.equal(items.find((item) => item.orgUnitId === ENGINEERING)?.role, 'manager');
});

test('a new mapping keeps the group exactly as it was sent', () => {
  const state = seedSignIn();
  const answer = addMapping(state, { groupPath: '/New Group ', role: 'author' }, NOW);
  assert.equal(answer.status, 201);
  assert.equal(answer.body.groupPath, '/New Group ');
  assert.equal(answer.body.orgUnitId, null);
  assert.equal(state.mappings.includes(answer.body), true);
});

test('a mapping the contract refuses names what is wrong', () => {
  const state = seedSignIn();
  const before = state.mappings.length;
  assert.deepEqual(paths(addMapping(state, { groupPath: 'no-slash', role: 'admin' }, NOW)), [
    'body.groupPath',
  ]);
  assert.deepEqual(paths(addMapping(state, { groupPath: '/A', role: 'owner' }, NOW)), [
    'body.role',
  ]);
  const scoped = { groupPath: '/A', role: 'admin', orgUnitId: ENGINEERING };
  assert.deepEqual(paths(addMapping(state, scoped, NOW)), ['body.role']);
  assert.equal(state.mappings.length, before);
});

test('a group gives one role at one scope only once', () => {
  const state = seedSignIn();
  const [first, other] = state.mappings.filter((mapping) => mapping.orgUnitId === null);
  const again = { groupPath: first.groupPath, role: first.role };
  assert.equal(code(addMapping(state, again, NOW)), 'conflict');
  assert.equal(code(changeMapping(state, other.id, again)), 'conflict');
  // The same group and role over one team is another grant.
  const scoped = { groupPath: '/Team leads', role: 'manager' };
  assert.equal(addMapping(state, scoped, NOW).status, 201);
  assert.equal(addMapping(state, { ...scoped, orgUnitId: ENGINEERING }, NOW).status, 201);
});

test('a mapping changes only in what was sent, and one that is gone is not found', () => {
  const state = seedSignIn();
  const [first] = state.mappings;
  const answer = changeMapping(state, first.id, { role: 'author' });
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body, { ...first, role: 'author' });
  assert.equal(code(changeMapping(state, NOBODY, { role: 'author' })), 'not_found');
  assert.deepEqual(paths(changeMapping(state, first.id, {})), ['body']);
});

test('a removed mapping is gone, and cannot be removed twice', () => {
  const state = seedSignIn();
  const [first] = state.mappings;
  assert.equal(removeMapping(state, first.id).status, 204);
  assert.equal(state.mappings.includes(first), false);
  assert.equal(code(removeMapping(state, first.id)), 'not_found');
});

test('a token gives its secret when it is made, and never in the list', () => {
  const state = seedSignIn();
  const made = issueToken(state, { label: ' Okta ' }, NOW);
  assert.equal(made.status, 201);
  assert.equal(made.body.label, 'Okta');
  assert.match(made.body.token, /^scim_/);
  const listed = listTokens(state).body.items;
  assert.equal(listed[0].id, made.body.id, 'newest first');
  assert.equal(JSON.stringify(listed).includes(made.body.token), false);
  assert.equal(issueToken(state, {}, NOW).body.label, null);
});

test('a token name the API refuses is refused here', () => {
  const state = seedSignIn();
  assert.deepEqual(paths(issueToken(state, { label: 'x'.repeat(201) }, NOW)), ['body.label']);
  assert.deepEqual(paths(issueToken(state, { label: '   ' }, NOW)), ['body.label']);
  assert.deepEqual(paths(issueToken(state, { label: 'A', more: 1 }, NOW)), ['body']);
});

test('a revoked token stays listed with when it was revoked, and a repeat changes nothing', () => {
  const state = seedSignIn();
  const active = state.tokens.find((token) => token.revokedAt === null);
  assert.equal(revokeToken(state, active.id, NOW).status, 204);
  assert.equal(active.revokedAt, NOW);
  assert.equal(revokeToken(state, active.id, '2027-01-01T00:00:00.000Z').status, 204);
  assert.equal(active.revokedAt, NOW);
  assert.equal(code(revokeToken(state, NOBODY, NOW)), 'not_found');
});
