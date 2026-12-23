import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const realm = JSON.parse(readFileSync('deploy/keycloak/lms-realm.json', 'utf8'));
const TOP = 'LMS reset password';

const stepsOf = (alias) => {
  const flow = realm.authenticationFlows.find((f) => f.alias === alias);
  assert.ok(flow, `the flow ${alias}`);
  return flow.authenticationExecutions.toSorted((a, b) => a.priority - b.priority);
};
const settingsOf = (step) =>
  realm.authenticatorConfig.find((c) => c.alias === step.authenticatorConfig)?.config;
const nameOf = (step) => step.authenticator ?? step.flowAlias;
const stepIn = (alias, authenticator) =>
  stepsOf(alias).find((step) => step.authenticator === authenticator);

// Every step under a flow, with the flows inside it opened up.
const allUnder = (alias) =>
  stepsOf(alias).flatMap((step) => (step.flowAlias ? allUnder(step.flowAlias) : [step]));

test('a new realm uses our reset and our mail, and leaves the reset off until mail is set', () => {
  assert.equal(realm.resetCredentialsFlow, TOP);
  assert.equal(realm.emailTheme, 'open-lms');
  assert.ok(!realm.resetPasswordAllowed);
  assert.equal(realm.smtpServer, undefined);
  assert.equal(realm.attributes, undefined);
  assert.equal(realm.passwordPolicy, undefined);
});

test('every check comes after the mail, and the new password after every check', () => {
  assert.deepEqual(stepsOf(TOP).map(nameOf), [
    'reset-credentials-choose-user',
    'reset-credential-email',
    'LMS reset directory sign-in',
    'LMS reset has a password',
    'LMS reset has no password',
    'LMS reset code',
    'LMS reset admin without a code',
    'reset-password',
  ]);
  for (const step of stepsOf(TOP)) {
    assert.equal(step.requirement, step.flowAlias ? 'CONDITIONAL' : 'REQUIRED', nameOf(step));
  }
});

test('an admin is whoever the sign-in takes for one', () => {
  const atSignIn = stepIn('LMS admin OTP', 'conditional-user-role');
  const atReset = stepIn('LMS reset admin without a code', 'conditional-user-role');
  assert.deepEqual(settingsOf(atReset), settingsOf(atSignIn));
  assert.equal(atReset.requirement, 'REQUIRED');
});

test('an admin is refused unless the code step was passed', () => {
  const alias = 'LMS reset admin without a code';
  assert.deepEqual(settingsOf(stepIn(alias, 'conditional-sub-flow-executed')), {
    flow_to_check: 'LMS reset code',
    check_result: 'not-executed',
  });
  assert.deepEqual(settingsOf(stepIn(alias, 'deny-access-authenticator')), {
    denyErrorMessage: 'resetAdminWithoutCodeMessage',
  });
});

test('whoever has a code enters it, and the reset never sets one up or takes one away', () => {
  assert.deepEqual(
    stepsOf('LMS reset code').map((step) => [step.authenticator, step.requirement]),
    [
      ['conditional-user-configured', 'REQUIRED'],
      ['auth-otp-form', 'REQUIRED'],
    ],
  );
  assert.ok(!allUnder(TOP).some((step) => step.authenticator === 'reset-otp'));
});

test('someone without a password here is refused, and so is someone from a directory', () => {
  const refused = { denyErrorMessage: 'resetOtherSignInMessage' };
  for (const alias of ['LMS reset directory sign-in', 'LMS reset has no password']) {
    assert.deepEqual(settingsOf(stepIn(alias, 'deny-access-authenticator')), refused, alias);
  }
  assert.deepEqual(
    settingsOf(stepIn('LMS reset has no password', 'conditional-sub-flow-executed')),
    { flow_to_check: 'LMS reset has a password', check_result: 'not-executed' },
  );
  const directory = settingsOf(stepIn('LMS reset directory sign-in', 'conditional-user-attribute'));
  assert.equal(directory.attribute_name, 'LDAP_ID');
  assert.equal(directory.not, 'false');
});

// The password form only tells Keycloak what to look for: a required step beside it keeps it
// from ever being shown.
test('having a password is asked without showing a password form', () => {
  assert.deepEqual(
    stepsOf('LMS reset has a password').map((step) => [nameOf(step), step.requirement]),
    [
      ['conditional-user-configured', 'REQUIRED'],
      ['auth-password-form', 'ALTERNATIVE'],
      ['LMS reset password found', 'REQUIRED'],
    ],
  );
  assert.deepEqual(stepsOf('LMS reset password found').map(nameOf), ['allow-access-authenticator']);
});

test('the person signs in again after a reset', () => {
  assert.deepEqual(settingsOf(stepIn(TOP, 'reset-credential-email')), { 'force-login': 'true' });
});

test('every step that names settings has them, and no two steps share them', () => {
  const named = allUnder(TOP)
    .map((step) => step.authenticatorConfig)
    .filter(Boolean);
  assert.equal(new Set(named).size, named.length);
  for (const alias of named) {
    assert.ok(
      realm.authenticatorConfig.some((c) => c.alias === alias),
      alias,
    );
  }
});
