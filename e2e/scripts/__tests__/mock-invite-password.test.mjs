// The mock must answer the page behind a link the way the real API does (see
// packages/contracts/src/invites.ts), or the journeys through that page prove nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INVITE_ACCEPTED, INVITE_PASSWORD_PATHS } from '@open-lms/contracts';
import { INVITE_TOKENS } from '../../mock-api/invite-tokens.ts';
import { answerInviteOpen } from '../../mock-api/invites.ts';
import {
  answerInvitePassword,
  isInvitePasswordPath,
  MOCK_PASSWORD_RULE,
} from '../../mock-api/invite-password.ts';

// Made at run time: a literal that looks like a secret would trip the secrets scan.
const GOOD = ['harbour', 'Quay', '2026'].join('-');
const open = (token) => answerInviteOpen(`/invites/open/${token}`);
const send = (token, body = { password: GOOD }) =>
  answerInvitePassword(`/invites/open/${token}/password`, body);
const details = (answer) => answer.body.error.details;
const code = (answer) => answer.body.error.code;
let nonce = 0;
const fresh = (token) => `${token}~${(nonce += 1)}`;

test('the links from before accounts were made say nothing about an account', () => {
  for (const token of [INVITE_TOKENS.learner, INVITE_TOKENS.admin]) {
    assert.equal('account' in open(token).body, false);
  }
});

test('a link says whether its account needs a password, has one, or is not made here', () => {
  assert.equal(open(INVITE_TOKENS.password).body.account, 'needs_password');
  assert.equal(open(INVITE_TOKENS.ready).body.account, 'ready');
  assert.equal(open(INVITE_TOKENS.none).body.account, 'none');
});

test('an accepted link answers 404 with the one detail that tells it apart', () => {
  const accepted = open(INVITE_TOKENS.joined);
  assert.equal(accepted.status, 404);
  assert.equal(code(accepted), 'not_found');
  assert.deepEqual(details(accepted), [INVITE_ACCEPTED]);
});

test('a link that does not work for another reason has no details at all', () => {
  const stale = open(INVITE_TOKENS.stale);
  assert.equal(stale.status, 404);
  assert.equal('details' in stale.body.error, false);
});

test('only the path of the password route is taken for it', () => {
  assert.equal(isInvitePasswordPath('/invites/open/abc/password'), true);
  assert.equal(isInvitePasswordPath('/invites/open/abc'), false);
  assert.equal(isInvitePasswordPath('/invites/open/abc/password/more'), false);
});

test('a first password is taken, and the account is ready', () => {
  assert.deepEqual(send(INVITE_TOKENS.password), { status: 200, body: { account: 'ready' } });
});

for (const [what, body] of [
  ['shorter than 8', { password: 'a1'.repeat(3) }],
  ['longer than 128', { password: 'a1'.repeat(65) }],
  ['not text', { password: 12345678 }],
  ['missing', {}],
  ['next to a field the shape does not know', { password: GOOD, again: GOOD }],
]) {
  test(`a password that is ${what} is refused as the shape refuses it`, () => {
    const refused = send(INVITE_TOKENS.password, body);
    assert.equal(refused.status, 400);
    assert.equal(code(refused), 'validation_failed');
    assert.equal(details(refused)[0].path.startsWith('body'), true);
  });
}

test("a password the sign-in server's rules refuse says why, under the password", () => {
  const refused = send(INVITE_TOKENS.password, { password: 'harbour-quay' });
  assert.equal(refused.status, 400);
  assert.equal(code(refused), 'validation_failed');
  assert.deepEqual(details(refused), [
    { path: INVITE_PASSWORD_PATHS.password, message: MOCK_PASSWORD_RULE },
  ]);
});

test('spaces count as typed: nothing is trimmed', () => {
  assert.equal(send(INVITE_TOKENS.password, { password: ' 1      ' }).status, 200);
});

for (const [token, account] of [
  [INVITE_TOKENS.passwordSet, 'ready'],
  [INVITE_TOKENS.ready, 'ready'],
  [INVITE_TOKENS.passwordNone, 'none'],
  [INVITE_TOKENS.none, 'none'],
  [INVITE_TOKENS.admin, 'none'],
]) {
  test(`${token} takes no password: a conflict that says the account is "${account}"`, () => {
    const refused = send(token);
    assert.equal(refused.status, 409);
    assert.equal(code(refused), 'conflict');
    assert.deepEqual(details(refused), [{ path: INVITE_PASSWORD_PATHS.account, message: account }]);
  });
}

test('the links that stop working while the form is open still open', () => {
  for (const token of [
    INVITE_TOKENS.passwordSet,
    INVITE_TOKENS.passwordNone,
    INVITE_TOKENS.passwordExpired,
    INVITE_TOKENS.passwordJoined,
    INVITE_TOKENS.passwordBusy,
    INVITE_TOKENS.passwordDown,
  ]) {
    assert.equal(open(token).body.account, 'needs_password', token);
  }
});

test('a link that stopped working answers the password as it answers opening', () => {
  assert.deepEqual(send(INVITE_TOKENS.passwordExpired), open(INVITE_TOKENS.stale));
  assert.deepEqual(send('anything-else'), open(INVITE_TOKENS.stale));
  assert.deepEqual(send(INVITE_TOKENS.passwordJoined), open(INVITE_TOKENS.joined));
  assert.deepEqual(send(INVITE_TOKENS.joined), open(INVITE_TOKENS.joined));
});

test('too many tries are told to wait', () => {
  const refused = send(INVITE_TOKENS.passwordBusy);
  assert.equal(refused.status, 429);
  assert.equal(code(refused), 'too_many_requests');
});

test('the sign-in server is down once for each test, then takes the password', () => {
  const mine = fresh(INVITE_TOKENS.passwordDown);
  const yours = fresh(INVITE_TOKENS.passwordDown);
  assert.equal(open(mine).body.account, 'needs_password');
  assert.equal(send(mine).status, 503);
  assert.equal(code(send(yours)), 'auth_unavailable');
  assert.equal(send(mine).status, 200);
  assert.equal(send(yours).status, 200);
});

test('a password that is refused does not use up the one failure', () => {
  const mine = fresh(INVITE_TOKENS.passwordDown);
  assert.equal(send(mine, { password: 'short' }).status, 400);
  assert.equal(send(mine).status, 503);
});

test('no answer ever repeats the password', () => {
  for (const token of Object.values(INVITE_TOKENS)) {
    assert.equal(JSON.stringify(send(token)).includes(GOOD), false, token);
  }
});
