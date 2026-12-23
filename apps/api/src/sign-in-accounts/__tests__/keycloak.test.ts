import { describe, expect, it } from 'vitest';
import { type LogEntry } from '../../http/request-context.js';
import { AccountsFault } from '../fault.js';
import { keycloakAccounts } from '../keycloak.js';
import { ADMIN, fakeHttp, faultOf, ok, SETTINGS, tokenAnswer } from './fake-http.js';

const EMAIL = 'ada@example.org';
const PASSWORD = 'correct horse battery';
const ADA = { id: 'u-ada', username: EMAIL, email: EMAIL, enabled: true };
const PERSON = { personId: 'person-1', organisationId: 'org-1', email: EMAIL, secondStep: false };
const LOOKUP = `${ADMIN}/users?email=ada%40example.org&exact=true`;
const noPassword = [ok([ADA]), ok([]), ok([])];

/** The accounts of one test, signed in already: `asked()` leaves the token request out. */
function world(...answers: Parameters<typeof fakeHttp>) {
  const fake = fakeHttp(tokenAnswer('the-access-token'), ...answers);
  const logged: LogEntry[] = [];
  const accounts = keycloakAccounts(SETTINGS, {
    http: fake.http,
    log: (entry) => logged.push(entry),
  });
  const asked = () => fake.asked.slice(1).map(({ method, url }) => `${method} ${url}`);
  return { accounts, logged, asked, fake };
}

describe('ensureFor', () => {
  it('makes the account when the server knows no such address', async () => {
    const w = world(ok([]), ok(undefined, 201));

    await w.accounts.ensureFor(PERSON);

    expect(w.asked()).toEqual([`GET ${LOOKUP}`, `POST ${ADMIN}/users`]);
    expect(w.logged).toEqual([
      { level: 'info', msg: 'invite account created', personId: 'person-1' },
    ]);
  });

  it('changes nothing when the account is there', async () => {
    const w = world(ok([ADA]));

    await w.accounts.ensureFor(PERSON);

    expect(w.asked()).toEqual([`GET ${LOOKUP}`]);
    expect(w.logged).toEqual([
      { level: 'info', msg: 'invite account exists', personId: 'person-1' },
    ]);
  });

  it('reads a clash on create as an account that is there', async () => {
    const w = world(ok([]), ok(undefined, 409));

    await w.accounts.ensureFor(PERSON);

    expect(w.logged).toEqual([
      { level: 'info', msg: 'invite account exists', personId: 'person-1' },
    ]);
  });

  it('can be asked again for the same person, and makes one account', async () => {
    const w = world(ok([]), ok(undefined, 201), ok([ADA]));

    await w.accounts.ensureFor(PERSON);
    await w.accounts.ensureFor(PERSON);

    expect(w.asked()).toEqual([`GET ${LOOKUP}`, `POST ${ADMIN}/users`, `GET ${LOOKUP}`]);
    expect(w.logged.map((line) => line.msg)).toEqual([
      'invite account created',
      'invite account exists',
    ]);
  });

  it('makes the person their own account beside one whose address only holds theirs', async () => {
    const w = world(ok([{ id: 'u-other', email: 'ada@example.org.uk' }]), ok(undefined, 201));

    await w.accounts.ensureFor(PERSON);

    expect(w.asked()).toContain(`POST ${ADMIN}/users`);
  });

  it.each([
    ['the lookup answers 500', [ok(undefined, 500)], { step: 'lookup', status: 500 }],
    ['the lookup answers 403', [ok(undefined, 403)], { step: 'lookup', status: 403 }],
    ['the create answers 503', [ok([]), ok(undefined, 503)], { step: 'create', status: 503 }],
    ['the answer is not a list', [ok({})], { step: 'lookup', reason: 'unreadable' }],
    ['the server is too slow', [new AccountsFault('timeout')], { reason: 'timeout' }],
  ])('fails, and says why by step and status, when %s', async (_what, answers, why) => {
    const w = world(...answers);

    const fault = await faultOf(w.accounts.ensureFor(PERSON));

    expect(fault).toMatchObject(why);
    expect(w.logged).toEqual([
      expect.objectContaining({
        level: 'warn',
        msg: 'invite account request failed',
        personId: 'person-1',
        reason: fault.reason,
      }),
    ]);
  });

  it('makes no account when the lookup failed', async () => {
    const w = world(ok(undefined, 500));

    await faultOf(w.accounts.ensureFor(PERSON));

    expect(w.asked()).toEqual([`GET ${LOOKUP}`]);
  });
});

describe('firstPassword.stateOf', () => {
  it.each([
    ['none', 'the server knows no such address', [ok([])]],
    ['needs_password', 'the account has no way in yet', noPassword],
    ['ready', 'the account has a password', [ok([ADA]), ok([{ type: 'password' }])]],
    ['ready', 'the account comes from a directory', [ok([{ ...ADA, federationLink: 'ldap' }])]],
    ['ready', 'another provider signs the account in', [ok([ADA]), ok([]), ok([{ userId: 'x' }])]],
  ])('is %s when %s', async (state, _when, answers) => {
    const w = world(...answers);

    expect(await w.accounts.firstPassword.stateOf(PERSON)).toBe(state);
    expect(w.logged).toEqual([]);
  });

  it('fails and logs when the server does', async () => {
    const w = world(ok([ADA]), ok(undefined, 502));

    const fault = await faultOf(w.accounts.firstPassword.stateOf(PERSON));

    expect(fault).toMatchObject({ step: 'credentials', status: 502 });
    expect(w.logged).toMatchObject([{ msg: 'invite account request failed', step: 'credentials' }]);
  });
});

describe('firstPassword.choose', () => {
  const RESET = `PUT ${ADMIN}/users/u-ada/reset-password`;

  it('sets the password of an account that has no way in yet', async () => {
    const w = world(...noPassword, ok(undefined, 204));

    expect(await w.accounts.firstPassword.choose(PERSON, PASSWORD)).toEqual({ ok: true });
    expect(w.asked().at(-1)).toBe(RESET);
    expect(JSON.parse(w.fake.asked.at(-1)?.body ?? '')).toMatchObject({
      value: PASSWORD,
      temporary: false,
    });
  });

  it.each([
    ['ready', 'the account has a password', [ok([ADA]), ok([{ type: 'password' }])]],
    ['ready', 'the account comes from a directory', [ok([{ ...ADA, federationLink: 'ldap' }])]],
    ['none', 'the server knows no such address', [ok([])]],
  ])('refuses as %s, and sets nothing, when %s', async (refused, _when, answers) => {
    const w = world(...answers);

    expect(await w.accounts.firstPassword.choose(PERSON, PASSWORD)).toEqual({ ok: false, refused });
    expect(w.asked()).not.toContain(RESET);
    expect(w.asked().every((request) => request.startsWith('GET '))).toBe(true);
  });

  it('passes on the server’s rule when its password rules say no', async () => {
    const rule = 'Invalid password: minimum length 12.';
    const w = world(...noPassword, ok({ error_description: rule }, 400));

    expect(await w.accounts.firstPassword.choose(PERSON, 'short one')).toEqual({
      ok: false,
      refused: 'rules',
      rule,
    });
  });

  it.each([
    ['repeats the password', `Invalid password: "${PASSWORD}" is on the list of common ones.`],
    ['is longer than a sentence', `Invalid password: ${'x'.repeat(300)}`],
  ])('drops a rule that %s', async (_what, said) => {
    const w = world(...noPassword, ok({ error_description: said }, 400));

    expect(await w.accounts.firstPassword.choose(PERSON, PASSWORD)).toEqual({
      ok: false,
      refused: 'rules',
      rule: undefined,
    });
  });

  it('fails and logs when the server does', async () => {
    const w = world(...noPassword, ok(undefined, 500));

    const fault = await faultOf(w.accounts.firstPassword.choose(PERSON, PASSWORD));

    expect(fault).toMatchObject({ step: 'password', status: 500 });
    expect(w.logged).toMatchObject([
      { msg: 'invite account request failed', personId: 'person-1' },
    ]);
  });
});

describe('what it writes to the log', () => {
  it('never holds the secret, a token, an address or a password, whatever happened', async () => {
    const scenes: Parameters<typeof fakeHttp>[] = [
      [ok([]), ok(undefined, 201)],
      [ok([ADA])],
      [ok([]), ok(undefined, 409)],
      [ok({ error: EMAIL }, 500)],
      [ok([ADA]), ok({ errorMessage: `no credentials for ${EMAIL}` }, 403)],
      [...noPassword, ok({ error_description: `"${PASSWORD}" is too common` }, 400)],
      [...noPassword, ok({ errorMessage: `${PASSWORD} ${SETTINGS.clientSecret}` }, 500)],
      [new AccountsFault('unreachable')],
    ];
    const logged: LogEntry[] = [];
    for (const answers of scenes) {
      const w = world(...answers);
      await w.accounts.ensureFor(PERSON).catch(() => undefined);
      await w.accounts.firstPassword.stateOf(PERSON).catch(() => undefined);
      await w.accounts.firstPassword.choose(PERSON, PASSWORD).catch(() => undefined);
      logged.push(...w.logged);
    }

    expect(logged.length).toBeGreaterThan(scenes.length);
    const written = JSON.stringify(logged);
    for (const secret of [SETTINGS.clientSecret, 'the-access-token', EMAIL, PASSWORD, 'u-ada']) {
      expect(written).not.toContain(secret);
    }
    for (const line of logged) {
      const allowed = ['level', 'msg', 'personId', 'reason', 'step', 'status'];
      expect(Object.keys(line).filter((key) => !allowed.includes(key))).toEqual([]);
    }
  });
});
