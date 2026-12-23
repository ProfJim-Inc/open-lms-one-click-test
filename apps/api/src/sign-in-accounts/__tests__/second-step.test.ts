import { describe, expect, it } from 'vitest';
import { type LogEntry } from '../../http/request-context.js';
import { AccountsFault } from '../fault.js';
import { type HttpAnswer } from '../http.js';
import { keycloakAccounts } from '../keycloak.js';
import { ADMIN, fakeHttp, faultOf, ok, SETTINGS, tokenAnswer } from './fake-http.js';

const EMAIL = 'ada@example.org';
const PASSWORD = 'correct horse battery';
const ADA = { id: 'u-ada', username: EMAIL, email: EMAIL, enabled: true };
const ADMIN_PERSON = {
  personId: 'person-1',
  organisationId: 'org-1',
  email: EMAIL,
  secondStep: true,
};
const LEARNER = { ...ADMIN_PERSON, secondStep: false };
const ROLE = { id: 'r-admin', name: 'lms-admin' };

const LOOKUP = `GET ${ADMIN}/users?email=ada%40example.org&exact=true`;
const CREATE = `POST ${ADMIN}/users`;
const USER = `${ADMIN}/users/u-ada`;
const WAY_IN = [`GET ${USER}/credentials`, `GET ${USER}/federated-identity`];
const HELD = `GET ${USER}/role-mappings/realm`;
const OFFER = `GET ${USER}/role-mappings/realm/available`;
const GIVE = `POST ${USER}/role-mappings/realm`;
const SET = `PUT ${USER}/reset-password`;

const found = ok([ADA]);
const noWayIn = [ok([]), ok([])];
const roleGiven = [ok([]), ok([ROLE]), ok(undefined, 204)];
const done = ok(undefined, 204);

/** Ways giving the role goes wrong, each after the account was found without a way in. */
const ROLE_FAILURES: [string, (HttpAnswer | Error)[], object][] = [
  [
    'its roles cannot be read',
    [ok(undefined, 403)],
    { reason: 'status', step: 'roles', status: 403 },
  ],
  ['the realm has no such role', [ok([]), ok([])], { reason: 'no_role', step: 'role_offer' }],
  [
    'the client may not give it',
    [ok([]), ok([ROLE]), ok({ error: 'HTTP 403 Forbidden' }, 403)],
    { reason: 'status', step: 'role', status: 403 },
  ],
  ['the server stops answering', [ok([]), new AccountsFault('timeout')], { reason: 'timeout' }],
];

function world(...answers: Parameters<typeof fakeHttp>) {
  const fake = fakeHttp(tokenAnswer('the-access-token'), ...answers);
  const logged: LogEntry[] = [];
  const accounts = keycloakAccounts(SETTINGS, {
    http: fake.http,
    log: (entry) => logged.push(entry),
  });
  const asked = () => fake.asked.slice(1).map(({ method, url }) => `${method} ${url}`);
  return { accounts, logged, asked, fake, messages: () => logged.map((line) => line.msg) };
}

const holdsNothingSecret = (logged: LogEntry[]) => {
  const written = JSON.stringify(logged);
  for (const secret of [EMAIL, PASSWORD, SETTINGS.clientSecret, 'the-access-token', 'u-ada']) {
    expect(written).not.toContain(secret);
  }
};

describe('ensureFor, for someone whose role needs a one-time code', () => {
  it('gives a new account the role, after making it and before anything else can', async () => {
    const w = world(ok([]), ok(undefined, 201), found, ...noWayIn, ...roleGiven);

    await w.accounts.ensureFor(ADMIN_PERSON);

    expect(w.asked()).toEqual([LOOKUP, CREATE, LOOKUP, ...WAY_IN, HELD, OFFER, GIVE]);
    expect(w.logged).toEqual([
      { level: 'info', msg: 'invite account created', personId: 'person-1' },
      { level: 'info', msg: 'invite account role given', personId: 'person-1' },
    ]);
  });

  it('gives it to an account that is there but cannot be signed in to yet', async () => {
    const w = world(found, ...noWayIn, ...roleGiven);

    await w.accounts.ensureFor(ADMIN_PERSON);

    expect(w.asked()).toEqual([LOOKUP, ...WAY_IN, HELD, OFFER, GIVE]);
    expect(w.messages()).toEqual(['invite account exists', 'invite account role given']);
  });

  it('gives the role named in the settings', async () => {
    const fake = fakeHttp(
      tokenAnswer(),
      found,
      ...noWayIn,
      ok([]),
      ok([ROLE, { id: 'r-staff', name: 'staff-admin' }]),
      done,
    );
    const accounts = keycloakAccounts(
      { ...SETTINGS, adminRole: 'staff-admin' },
      { http: fake.http, log: () => undefined },
    );

    await accounts.ensureFor(ADMIN_PERSON);

    expect(JSON.parse(fake.asked.at(-1)?.body ?? '')).toEqual([
      { id: 'r-staff', name: 'staff-admin' },
    ]);
  });

  it('asks for nothing more when the role is held, so asking again is harmless', async () => {
    const w = world(found, ...noWayIn, ok([ROLE]));

    await w.accounts.ensureFor(ADMIN_PERSON);

    expect(w.asked()).toEqual([LOOKUP, ...WAY_IN, HELD]);
    expect(w.messages()).toEqual(['invite account exists']);
  });

  it.each([
    ['has a password', [found, ok([{ type: 'password' }])]],
    ['has another credential', [found, ok([{ type: 'otp' }])]],
    ['signs in through a linked provider', [found, ok([]), ok([{ identityProvider: 'school' }])]],
    ['is kept by a directory', [ok([{ ...ADA, federationLink: 'ldap-1' }])]],
  ])('never changes an account that %s', async (_what, answers) => {
    const w = world(...answers);

    await w.accounts.ensureFor(ADMIN_PERSON);

    expect(w.asked().filter((request) => request.includes('role-mappings'))).toEqual([]);
    expect(w.asked().filter((request) => !request.startsWith('GET'))).toEqual([]);
    expect(w.logged).toEqual([
      { level: 'info', msg: 'invite account exists', personId: 'person-1' },
      { level: 'info', msg: 'invite account role skipped', personId: 'person-1' },
    ]);
  });

  it('asks about no role for someone whose roles need no code', async () => {
    const created = world(ok([]), ok(undefined, 201));
    const there = world(found);

    await created.accounts.ensureFor(LEARNER);
    await there.accounts.ensureFor(LEARNER);

    expect(created.asked()).toEqual([LOOKUP, CREATE]);
    expect(there.asked()).toEqual([LOOKUP]);
  });

  it.each(ROLE_FAILURES)(
    'keeps the account and does not fail when %s',
    async (_what, answers, fault) => {
      const w = world(ok([]), ok(undefined, 201), found, ...noWayIn, ...answers);

      await expect(w.accounts.ensureFor(ADMIN_PERSON)).resolves.toBeUndefined();

      expect(w.logged).toEqual([
        { level: 'info', msg: 'invite account created', personId: 'person-1' },
        { level: 'warn', msg: 'invite account role failed', personId: 'person-1', ...fault },
      ]);
      holdsNothingSecret(w.logged);
    },
  );

  it('logs the role as failed, and not the account, when the new account cannot be read back', async () => {
    const w = world(ok([]), ok(undefined, 201), ok(undefined, 502));

    await expect(w.accounts.ensureFor(ADMIN_PERSON)).resolves.toBeUndefined();

    expect(w.messages()).toEqual(['invite account created', 'invite account role failed']);
    expect(w.logged[1]).toMatchObject({ reason: 'status', step: 'lookup', status: 502 });
  });

  it('still fails, as before, when the account itself cannot be made', async () => {
    const w = world(ok([]), ok(undefined, 500));

    const fault = await faultOf(w.accounts.ensureFor(ADMIN_PERSON));

    expect(fault).toMatchObject({ step: 'create', status: 500 });
    expect(w.messages()).toEqual(['invite account request failed']);
  });
});

// The role comes before the password, always: an account that could be signed in to with a
// password alone would never be asked for a code, and its code would not count.
describe('firstPassword.choose, for someone whose role needs a one-time code', () => {
  it('gives the role first, then sets the password', async () => {
    const w = world(found, ...noWayIn, ...roleGiven, done);

    const chosen = await w.accounts.firstPassword.choose(ADMIN_PERSON, PASSWORD);

    expect(chosen).toEqual({ ok: true });
    expect(w.asked()).toEqual([LOOKUP, ...WAY_IN, HELD, OFFER, GIVE, SET]);
    expect(w.messages()).toEqual(['invite account role given']);
  });

  it('sets the password at once when the invite gave the role already', async () => {
    const w = world(found, ...noWayIn, ok([ROLE]), done);

    await w.accounts.firstPassword.choose(ADMIN_PERSON, PASSWORD);

    expect(w.asked()).toEqual([LOOKUP, ...WAY_IN, HELD, SET]);
    expect(w.logged).toEqual([]);
  });

  it.each(ROLE_FAILURES)('sets no password when %s', async (_what, answers, fault) => {
    const w = world(found, ...noWayIn, ...answers);

    const thrown = await faultOf(w.accounts.firstPassword.choose(ADMIN_PERSON, PASSWORD));

    expect(thrown).toMatchObject(fault);
    expect(w.asked()).not.toContain(SET);
    expect(w.fake.asked.every((request) => !request.body?.includes(PASSWORD))).toBe(true);
    expect(w.logged).toEqual([
      { level: 'warn', msg: 'invite account role failed', personId: 'person-1', ...fault },
    ]);
    holdsNothingSecret(w.logged);
  });

  it('gives no role and sets nothing on an account that can already be signed in to', async () => {
    const w = world(found, ok([{ type: 'password' }]));

    const chosen = await w.accounts.firstPassword.choose(ADMIN_PERSON, PASSWORD);

    expect(chosen).toEqual({ ok: false, refused: 'ready' });
    expect(w.asked()).toEqual([LOOKUP, WAY_IN[0]]);
  });

  it('asks about no role for someone whose roles need no code', async () => {
    const w = world(found, ...noWayIn, done);

    await w.accounts.firstPassword.choose(LEARNER, PASSWORD);

    expect(w.asked()).toEqual([LOOKUP, ...WAY_IN, SET]);
  });

  it('keeps the role when the password is then refused by the rules', async () => {
    const w = world(found, ...noWayIn, ...roleGiven, ok({ error_description: 'Too short.' }, 400));

    const chosen = await w.accounts.firstPassword.choose(ADMIN_PERSON, PASSWORD);

    expect(chosen).toEqual({ ok: false, refused: 'rules', rule: 'Too short.' });
    expect(w.asked().filter((request) => request.startsWith('DELETE'))).toEqual([]);
  });
});

describe('firstPassword.stateOf, for someone whose role needs a one-time code', () => {
  it('reads the account as for anyone, and changes nothing', async () => {
    const w = world(found, ...noWayIn);

    expect(await w.accounts.firstPassword.stateOf(ADMIN_PERSON)).toBe('needs_password');
    expect(w.asked()).toEqual([LOOKUP, ...WAY_IN]);
  });
});
