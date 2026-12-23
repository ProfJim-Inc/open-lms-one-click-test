import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type LogEntry } from '../../http/request-context.js';
import { fetchHttp } from '../http.js';
import { keycloakAccounts, type KeycloakAccounts } from '../keycloak.js';
import { faultOf } from './fake-http.js';
import { startFakeKeycloak, type FakeKeycloak } from './fake-server.js';

const PASSWORD = 'correct horse battery';
let made = 0;
const aPerson = () => ({
  personId: crypto.randomUUID(),
  organisationId: crypto.randomUUID(),
  email: `ada${++made}@example.org`,
  secondStep: false,
});
const anAdmin = () => ({ ...aPerson(), secondStep: true });

// The real HTTP function over the network of this machine, against a server that keeps accounts.
describe('sign-in accounts over HTTP, against a sign-in server on this machine', () => {
  let server: FakeKeycloak;
  let accounts: KeycloakAccounts;
  let realmRoles: FakeKeycloak['roles'] | undefined;
  const logged: LogEntry[] = [];
  const connect = (timeoutMs?: number) =>
    keycloakAccounts(server.settings, {
      http: fetchHttp({ timeoutMs }),
      log: (entry) => logged.push(entry),
    });

  beforeAll(async () => {
    server = await startFakeKeycloak();
    accounts = connect();
  });

  beforeEach(() => {
    logged.length = 0;
    server.requests.length = 0;
    server.failing = {};
    server.rules.minLength = 0;
    realmRoles ??= [...server.roles];
    server.roles = [...realmRoles];
  });

  afterAll(async () => {
    await server.close();
  });

  it('makes an account that is on, verified and has no password, then leaves it alone', async () => {
    const person = aPerson();

    await accounts.ensureFor(person);
    await accounts.ensureFor(person);

    expect(server.users.filter((user) => user.email === person.email)).toMatchObject([
      { username: person.email, emailVerified: true, enabled: true, credentials: [] },
    ]);
    expect(logged.map((line) => line.msg)).toEqual([
      'invite account created',
      'invite account exists',
    ]);
  });

  it('signs in once for many people invited at the same moment', async () => {
    const fresh = connect();
    const people = Array.from({ length: 5 }, aPerson);

    await Promise.all(people.map((person) => fresh.ensureFor(person)));

    expect(server.requests.filter((request) => request.endsWith('/token'))).toHaveLength(1);
    expect(people.every((person) => server.userOf(person.email))).toBe(true);
  });

  it('takes a first password once, and never a second', async () => {
    const person = aPerson();
    await accounts.ensureFor(person);
    const before = await accounts.firstPassword.stateOf(person);

    const first = await accounts.firstPassword.choose(person, PASSWORD);
    const second = await accounts.firstPassword.choose(person, 'another password');

    expect(before).toBe('needs_password');
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: false, refused: 'ready' });
    expect(await accounts.firstPassword.stateOf(person)).toBe('ready');
    expect(server.userOf(person.email)?.credentials).toEqual([
      { type: 'password', value: PASSWORD, temporary: false },
    ]);
  });

  it('does not match a person to an account whose address only holds theirs', async () => {
    const person = aPerson();
    const longer = { ...aPerson(), email: `${person.email}.uk` };
    await accounts.ensureFor(longer);
    await accounts.firstPassword.choose(longer, PASSWORD);

    expect(await accounts.firstPassword.stateOf(person)).toBe('none');
    expect(await accounts.firstPassword.choose(person, PASSWORD)).toEqual({
      ok: false,
      refused: 'none',
    });
    await accounts.ensureFor(person);
    expect(await accounts.firstPassword.stateOf(person)).toBe('needs_password');
  });

  it('passes on the rule a password broke', async () => {
    const person = aPerson();
    await accounts.ensureFor(person);
    server.rules.minLength = 30;

    expect(await accounts.firstPassword.choose(person, PASSWORD)).toEqual({
      ok: false,
      refused: 'rules',
      rule: 'Invalid password: minimum length 30.',
    });
    expect(server.userOf(person.email)?.credentials).toEqual([]);
  });

  it('signs in again when the server has forgotten its token', async () => {
    const person = aPerson();
    await accounts.ensureFor(aPerson());
    server.forgetTokens();
    server.requests.length = 0;

    await accounts.ensureFor(person);

    expect(server.userOf(person.email)).toBeDefined();
    expect(server.requests.filter((request) => request.endsWith('/token'))).toHaveLength(1);
  });

  // From Keycloak 26.8.2 the admin API takes only a token that carries the `kc-admin-api` scope.
  it('logs status 401 at the first call when the client’s token lacks the admin scope', async () => {
    const person = aPerson();
    server.failing = { noAdminScope: true };
    server.forgetTokens();

    const fault = await faultOf(accounts.ensureFor(person));

    expect(fault).toMatchObject({ reason: 'status', step: 'lookup', status: 401 });
    expect(logged).toEqual([
      expect.objectContaining({
        level: 'warn',
        msg: 'invite account request failed',
        personId: person.personId,
        step: 'lookup',
        status: 401,
      }),
    ]);
    expect(server.userOf(person.email)).toBeUndefined();
  });

  it('works at the next call once the scope is added, with no restart and no wait', async () => {
    const person = aPerson();
    server.failing = { noAdminScope: true };
    server.forgetTokens();
    await faultOf(accounts.ensureFor(person));
    await faultOf(accounts.ensureFor(person));

    server.failing = {};
    await accounts.ensureFor(person);

    expect(server.userOf(person.email)).toBeDefined();
  });

  it('is a fault when the secret is wrong, and makes nothing', async () => {
    const person = aPerson();
    const wrong = keycloakAccounts(
      { ...server.settings, clientSecret: 'not-the-secret' },
      { http: fetchHttp(), log: (entry) => logged.push(entry) },
    );

    const fault = await faultOf(wrong.ensureFor(person));

    expect(fault).toMatchObject({ reason: 'status', step: 'token', status: 401 });
    expect(server.userOf(person.email)).toBeUndefined();
    expect(JSON.stringify(logged)).not.toContain('not-the-secret');
  });

  it('is a fault when the server answers 5xx', async () => {
    await accounts.ensureFor(aPerson());
    server.failing = { status: 503 };

    const fault = await faultOf(accounts.ensureFor(aPerson()));

    expect(fault).toMatchObject({ reason: 'status', step: 'lookup', status: 503 });
  });

  it('gives up on a server that does not answer', async () => {
    const impatient = connect(60);
    server.failing = { hang: true };
    const started = Date.now();

    const fault = await faultOf(impatient.ensureFor(aPerson()));

    expect(fault.reason).toBe('timeout');
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('is a fault when nothing listens at the address', async () => {
    const nowhere = keycloakAccounts(
      { ...server.settings, baseUrl: 'http://127.0.0.1:1' },
      { http: fetchHttp(), log: (entry) => logged.push(entry) },
    );

    expect((await faultOf(nowhere.ensureFor(aPerson()))).reason).toBe('unreachable');
  });

  describe('for someone whose role needs a one-time code', () => {
    const rolesOf = (email: string) => server.userOf(email)?.roles;
    const gives = () =>
      server.requests.filter(
        (asked) => asked.startsWith('POST') && asked.endsWith('/role-mappings/realm'),
      );

    it('makes the account with the role, and still without a password', async () => {
      const admin = anAdmin();

      await accounts.ensureFor(admin);

      expect(server.userOf(admin.email)).toMatchObject({
        roles: ['default-roles-lms', 'lms-admin'],
        credentials: [],
        enabled: true,
      });
      expect(logged.map((line) => line.msg)).toEqual([
        'invite account created',
        'invite account role given',
      ]);
    });

    it('gives the role once, however often the invite is sent', async () => {
      const admin = anAdmin();

      await accounts.ensureFor(admin);
      await accounts.ensureFor(admin);
      await accounts.ensureFor(admin);

      expect(rolesOf(admin.email)).toEqual(['default-roles-lms', 'lms-admin']);
      expect(gives()).toHaveLength(1);
    });

    it('gives no role to someone whose roles need no code', async () => {
      const learner = aPerson();

      await accounts.ensureFor(learner);
      await accounts.firstPassword.choose(learner, PASSWORD);

      expect(rolesOf(learner.email)).toEqual(['default-roles-lms']);
      expect(server.requests.filter((asked) => asked.includes('role-mappings'))).toEqual([]);
    });

    it('gives it when someone who was invited as a learner is an admin by the next invite', async () => {
      const person = aPerson();
      await accounts.ensureFor(person);

      await accounts.ensureFor({ ...person, secondStep: true });

      expect(rolesOf(person.email)).toEqual(['default-roles-lms', 'lms-admin']);
    });

    it('never gives it to an account that can already be signed in to', async () => {
      const person = aPerson();
      await accounts.ensureFor(person);
      await accounts.firstPassword.choose(person, PASSWORD);
      logged.length = 0;

      await accounts.ensureFor({ ...person, secondStep: true });

      expect(rolesOf(person.email)).toEqual(['default-roles-lms']);
      expect(logged.map((line) => line.msg)).toEqual([
        'invite account exists',
        'invite account role skipped',
      ]);
    });

    it('keeps the account when the role cannot be given, and gives it before the password later', async () => {
      const admin = anAdmin();
      server.failing = { roleStatus: 403 };
      await accounts.ensureFor(admin);
      const without = rolesOf(admin.email);
      server.failing = {};
      server.requests.length = 0;

      const chosen = await accounts.firstPassword.choose(admin, PASSWORD);

      expect(without).toEqual(['default-roles-lms']);
      expect(logged).toContainEqual({
        level: 'warn',
        msg: 'invite account role failed',
        personId: admin.personId,
        reason: 'status',
        step: 'role',
        status: 403,
      });
      expect(chosen).toEqual({ ok: true });
      expect(rolesOf(admin.email)).toContain('lms-admin');
      const order = server.requests.map((asked) => asked.split('/').at(-1));
      expect(order.indexOf('realm')).toBeLessThan(order.indexOf('reset-password'));
    });

    it.each([
      [
        'the client may not give the role',
        () => void (server.failing = { roleStatus: 403 }),
        { step: 'role', status: 403 },
      ],
      [
        'the realm has no such role',
        () => void (server.roles = server.roles.filter((role) => role.name !== 'lms-admin')),
        { reason: 'no_role' },
      ],
    ])('sets no password while %s', async (_what, breakIt, fault) => {
      const admin = anAdmin();
      breakIt();
      await accounts.ensureFor(admin);

      const thrown = await faultOf(accounts.firstPassword.choose(admin, PASSWORD));

      expect(thrown).toMatchObject(fault);
      expect(server.userOf(admin.email)).toMatchObject({
        credentials: [],
        roles: ['default-roles-lms'],
      });
      expect(await accounts.firstPassword.stateOf(admin)).toBe('needs_password');
    });
  });
});
