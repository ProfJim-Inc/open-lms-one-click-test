import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyReset, builtRealm, MAIL, oldRealm } from './password-reset-run.mjs';

const FLOW = 'LMS reset password';
const LIFESPAN = 'actionTokenGeneratedByUserLifespan.reset-credentials';
const MARK = 'lms.password-reset';
const NO_MAIL = Object.fromEntries(
  ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_SECURE', 'MAIL_FROM'].map(
    (name) => [name, ''],
  ),
);

// A flow as a tree, whether it comes from the realm file or from the stand-in Keycloak.
function inRealmFile(alias) {
  const realm = JSON.parse(readFileSync('deploy/keycloak/lms-realm.json', 'utf8'));
  const open = (name) =>
    realm.authenticationFlows
      .find((flow) => flow.alias === name)
      .authenticationExecutions.map((step) => ({
        step: step.flowAlias ?? step.authenticator,
        requirement: step.requirement,
        priority: step.priority,
        settings: step.authenticatorConfig,
        config: realm.authenticatorConfig.find((c) => c.alias === step.authenticatorConfig)?.config,
        inside: step.flowAlias && open(step.flowAlias),
      }));
  return open(alias);
}
function inKeycloak({ flows, steps }, alias) {
  const flow = flows.find((f) => f.alias === alias);
  return steps
    .filter((step) => step.parentFlow === flow.id)
    .map((step) => {
      const inner = flows.find((f) => f.id === step.flowId);
      return {
        step: inner?.alias ?? step.authenticator,
        requirement: step.requirement,
        priority: step.priority,
        settings: step.alias,
        config: step.config,
        inside: inner && inKeycloak({ flows, steps }, inner.alias),
      };
    });
}

test('with a mail server, an existing realm gets the reset a new realm is made with', (t) => {
  const { status, said, after, log } = applyReset(t, oldRealm(), MAIL);
  assert.equal(status, 0, log);
  assert.equal(said, 'turned on');
  assert.deepEqual(inKeycloak(after, FLOW), inRealmFile(FLOW));
  assert.equal(after.realm.resetCredentialsFlow, FLOW);
  assert.equal(after.realm.resetPasswordAllowed, true);
  assert.equal(after.realm.emailTheme, 'open-lms');
  assert.deepEqual(after.realm.attributes, { kept: 'yes', [LIFESPAN]: '1800', [MARK]: 'on' });
});

test('the reset goes on in one last step, after the whole flow is there', (t) => {
  const { calls } = applyReset(t, oldRealm(), MAIL);
  const onRealm = calls.filter((call) => /^update realms\/lms /.test(call));
  assert.equal(onRealm.length, 1);
  assert.equal(calls.at(-1), onRealm[0]);
});

test('run by hand without the password, it asks for it once and touches nothing', (t) => {
  const { status, errors, calls } = applyReset(t, oldRealm(), { ...MAIL, KC_CLI_PASSWORD: '' });
  assert.equal(status, 1);
  assert.deepEqual(errors, ["ERROR: Set KC_CLI_PASSWORD to the administrator's password"]);
  assert.deepEqual(calls, []);
});

test('a second start changes nothing', (t) => {
  const { after } = applyReset(t, oldRealm(), MAIL);
  const again = applyReset(t, after, MAIL);
  assert.equal(again.status, 0, again.log);
  assert.deepEqual(again.after, after);
  assert.deepEqual(again.verbs, ['get', 'get', 'get', 'create', 'update']);
  assert.match(again.calls[3], /^create partial-export /, 'the only extra call reads');
});

test('a start that was cut off is made good by the next one', (t) => {
  for (const failAt of [4, 12, 30]) {
    const half = applyReset(t, { ...oldRealm(), failAt }, MAIL);
    assert.notEqual(half.status, 0);
    assert.ok(!half.after.realm.resetPasswordAllowed, `on after call ${failAt} failed`);
    const next = applyReset(t, half.after, MAIL);
    assert.equal(next.status, 0, next.log);
    assert.deepEqual(inKeycloak(next.after, FLOW), inRealmFile(FLOW));
  }
});

test('a flow in use that someone changed by hand is left as it is, with an error', (t) => {
  const { after } = applyReset(t, oldRealm(), MAIL);
  after.steps.find((step) => step.authenticator === 'auth-otp-form').requirement = 'DISABLED';
  const again = applyReset(t, after, MAIL);
  assert.match(again.errors.join(), /was changed/);
  assert.deepEqual(again.after, after);
});

const settingsOf = ({ steps }, alias) => steps.find((step) => step.alias === alias);
const CODE_CHECK = 'LMS reset code not entered';

test('a setting in use that someone changed by hand is an error, and nothing is applied', (t) => {
  for (const change of [{ check_result: 'executed' }, { more: 'than ours' }]) {
    const { after } = applyReset(t, oldRealm(), MAIL);
    Object.assign(settingsOf(after, CODE_CHECK).config, change);
    const again = applyReset(t, after, MAIL);
    assert.equal(again.status, 1);
    assert.match(again.errors.join(), /was changed/);
    assert.deepEqual(again.after, after);
  }
});

test('a changed setting that is not in use yet is made again', (t) => {
  const before = builtRealm(t);
  settingsOf(before, CODE_CHECK).config.check_result = 'executed';
  const { status, after, log } = applyReset(t, before, MAIL);
  assert.equal(status, 0, log);
  assert.deepEqual(inKeycloak(after, FLOW), inRealmFile(FLOW));
});

test('the same settings in another order are no change', (t) => {
  const { after } = applyReset(t, oldRealm(), MAIL);
  for (const step of after.steps.filter(({ config }) => config)) {
    step.config = Object.fromEntries(Object.entries(step.config).toReversed());
  }
  const again = applyReset(t, after, MAIL);
  assert.equal(again.status, 0, again.log);
  assert.deepEqual(again.after, after);
});

test('without a mail server, one look is all an install gets', (t) => {
  for (const settings of [{}, NO_MAIL, { ...NO_MAIL, SMTP_HOST: ' ' }]) {
    const before = oldRealm();
    const { status, said, verbs, after } = applyReset(t, before, settings);
    assert.equal(status, 0);
    assert.equal(said, 'unchanged');
    assert.deepEqual(verbs, ['get']);
    assert.deepEqual(after, before);
  }
});

test('a reset that an administrator set up by hand is not taken over', (t) => {
  const theirs = {
    resetPasswordAllowed: true,
    smtpServer: { host: 'theirs' },
    emailTheme: 'theirs',
  };
  for (const attributes of [{}, { [MARK]: 'off' }]) {
    const before = oldRealm({ ...theirs, attributes });
    const { status, said, verbs, after } = applyReset(t, before, MAIL);
    assert.equal(status, 0);
    assert.equal(said, 'left alone: it was set up by hand');
    assert.deepEqual(verbs, ['get']);
    assert.deepEqual(after, before);
  }
});

test('a reset that an administrator set up by hand is not turned off', (t) => {
  const before = oldRealm({ resetPasswordAllowed: true, smtpServer: { host: 'theirs' } });
  const { said, after } = applyReset(t, before, NO_MAIL);
  assert.equal(said, 'unchanged');
  assert.deepEqual(after, before);
});

// Keycloak's own switch is the only setting for this. Our mark stays on, so it reads as their choice.
function switchedOff(t) {
  const { after } = applyReset(t, oldRealm(), MAIL);
  after.realm.resetPasswordAllowed = false;
  return after;
}
const LEFT_OFF = 'left alone: an administrator turned it off';

test('a reset that an administrator switched off stays off, until they switch it on', (t) => {
  const before = switchedOff(t);
  const { status, said, verbs, after } = applyReset(t, before, MAIL);
  assert.equal(status, 0);
  assert.equal(said, LEFT_OFF);
  assert.deepEqual(verbs, ['get']);
  assert.deepEqual(after, before);
  after.realm.resetPasswordAllowed = true;
  assert.equal(applyReset(t, after, MAIL).said, 'turned on');
});

test('mail going away and coming back does not undo what an administrator chose', (t) => {
  const before = switchedOff(t);
  const away = applyReset(t, before, NO_MAIL);
  assert.equal(away.said, LEFT_OFF);
  const realm = { ...before.realm, smtpServer: {} };
  assert.deepEqual(away.after, { ...before, realm });
  const still = applyReset(t, away.after, NO_MAIL);
  assert.equal(still.said, 'unchanged');
  assert.deepEqual(still.verbs, ['get']);
  const back = applyReset(t, still.after, MAIL);
  assert.equal(back.said, LEFT_OFF);
  assert.deepEqual(back.after.realm, realm);
});

test('when the mail server is taken away, the reset goes off and nothing gets looser', (t) => {
  const on = applyReset(t, oldRealm(), MAIL).after;
  const { said, after } = applyReset(t, on, NO_MAIL);
  assert.equal(said, 'turned off');
  assert.equal(after.realm.resetPasswordAllowed, false);
  assert.deepEqual(after.realm.smtpServer, {});
  assert.equal(after.realm.attributes[MARK], 'off');
  assert.equal(after.realm.passwordPolicy, 'length(8)');
  assert.equal(after.realm.resetCredentialsFlow, FLOW);
  assert.deepEqual(applyReset(t, after, NO_MAIL).verbs, ['get']);
  assert.equal(applyReset(t, after, MAIL).after.realm.resetPasswordAllowed, true);
});

test('a reset takes no shorter password than an invite does', (t) => {
  const contract = readFileSync('packages/contracts/src/invites.ts', 'utf8');
  const [, shortest] = /passwordMin: (\d+)/.exec(contract);
  for (const none of [{}, { passwordPolicy: '' }]) {
    const { after } = applyReset(t, builtRealm(t, none), MAIL);
    assert.equal(after.realm.passwordPolicy, `length(${shortest})`);
  }
});

test("an administrator's own password rules stay as they are", (t) => {
  for (const passwordPolicy of ['length(4)', 'digits(1) and notUsername(undefined)']) {
    const { after } = applyReset(t, builtRealm(t, { passwordPolicy }), MAIL);
    assert.equal(after.realm.passwordPolicy, passwordPolicy);
  }
});
