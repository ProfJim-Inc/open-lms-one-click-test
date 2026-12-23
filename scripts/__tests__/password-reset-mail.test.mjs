import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { applyReset, builtRealm, MAIL, oldRealm } from './password-reset-run.mjs';

const LOGIN = { SMTP_USER: 'lms', SMTP_PASSWORD: 'a "quoted\\ &pass$word`' };
const mailServer = (t, settings) => {
  const { status, log, after } = applyReset(t, builtRealm(t), { ...MAIL, ...settings });
  assert.equal(status, 0, log);
  return after.realm.smtpServer;
};

test('Keycloak gets the mail server the API has, encrypted', (t) => {
  assert.deepEqual(mailServer(t, {}), {
    host: 'mail.example.test',
    port: '587',
    from: 'no-reply@example.test',
    fromDisplayName: 'Open LMS',
    ssl: 'false',
    starttls: 'true',
    auth: 'false',
  });
});

test('a login is passed on as it is, whatever is in the password', (t) => {
  const { auth, authType, user, password } = mailServer(t, LOGIN);
  assert.deepEqual([auth, authType, user], ['true', 'basic', 'lms']);
  assert.equal(password, LOGIN.SMTP_PASSWORD);
});

test('encryption follows the same rules as in the API', (t) => {
  for (const [settings, ssl, starttls] of [
    [{ SMTP_PORT: '465' }, 'true', 'false'],
    [{ SMTP_PORT: '00465' }, 'true', 'false'],
    [{ SMTP_PORT: '465', SMTP_SECURE: 'false' }, 'false', 'true'],
    [{ SMTP_SECURE: 'true' }, 'true', 'false'],
    [{ SMTP_HOST: 'localhost' }, 'false', 'false'],
    [{ SMTP_HOST: '127.0.0.1' }, 'false', 'false'],
    [{ SMTP_HOST: '127.0.0.1', ...LOGIN }, 'false', 'true'],
    [{ SMTP_HOST: '127.example.test' }, 'false', 'true'],
  ]) {
    const mail = mailServer(t, settings);
    assert.deepEqual([mail.ssl, mail.starttls], [ssl, starttls], JSON.stringify(settings));
  }
});

test('the sender can be an address alone, or a name with one', (t) => {
  for (const [sender, from, name] of [
    ['no-reply@example.test', 'no-reply@example.test', ''],
    ['"The Academy" <no-reply@example.test>', 'no-reply@example.test', 'The Academy'],
    [' Académie <no-reply@example.test> ', 'no-reply@example.test', 'Académie'],
  ]) {
    const mail = mailServer(t, { MAIL_FROM: sender });
    assert.deepEqual([mail.from, mail.fromDisplayName], [from, name]);
  }
});

test('a setting that cannot be used is named without its value, and changes nothing', (t) => {
  for (const [settings, name] of [
    [{ SMTP_HOST: 'smtp://mail.example.test' }, 'SMTP_HOST'],
    [{ SMTP_PORT: 'wrong' }, 'SMTP_PORT'],
    [{ SMTP_PORT: '0' }, 'SMTP_PORT'],
    [{ SMTP_PORT: '70000' }, 'SMTP_PORT'],
    [{ SMTP_SECURE: 'yes' }, 'SMTP_SECURE'],
    [{ MAIL_FROM: 'nobody' }, 'MAIL_FROM'],
    [{ SMTP_USER: 'only-a-user' }, 'SMTP_USER'],
    [{ SMTP_PASSWORD: 'only-a-password' }, 'SMTP_USER'],
    [{ SMTP_PASSWORD: 'two\nlines', SMTP_USER: 'lms' }, 'SMTP_PASSWORD'],
  ]) {
    const { status, errors, calls } = applyReset(t, oldRealm(), { ...MAIL, ...settings });
    assert.notEqual(status, 0);
    assert.deepEqual(calls, [], name);
    assert.equal(errors.length, 1);
    // The start script shows a line only when it starts like this.
    assert.match(errors[0], new RegExp(`^ERROR: ${name} must be `));
    assert.ok(!errors[0].includes(Object.values(settings)[0]), name);
  }
});

test('half a set of mail settings counts as none', (t) => {
  for (const name of Object.keys(MAIL)) {
    const { said, verbs } = applyReset(t, oldRealm(), { ...MAIL, [name]: '' });
    assert.equal(said, 'unchanged');
    assert.deepEqual(verbs, ['get']);
  }
});
