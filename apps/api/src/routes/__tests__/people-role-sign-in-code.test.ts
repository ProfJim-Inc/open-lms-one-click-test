import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { PersonRoleGiven, ROLES } from '@open-lms/contracts';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { type Principal } from '../../auth/principal.js';
import { type LogEntry } from '../../http/request-context.js';
import { inviteSetup } from '../../invites/setup.js';
import {
  startFakeKeycloak,
  type FakeKeycloak,
} from '../../sign-in-accounts/__tests__/fake-server.js';
import { fetchHttp } from '../../sign-in-accounts/http.js';
import { keycloakAccounts } from '../../sign-in-accounts/keycloak.js';
import { roleRows, seedPrincipal, seedSignedIn } from '../../__tests__/people.js';
import { signedInAs, testApp } from '../../__tests__/test-app.js';
import { registerPeopleRoutes } from '../people.js';

const SERVER_ROLE = 'lms-admin';
let t: OpenTestDb;
let org: string;
let owner: Principal;
let server: FakeKeycloak;
let allRoles: FakeKeycloak['roles'];
const logged: LogEntry[] = [];
let made = 0;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  owner = await seedPrincipal(t, org, 'it_admin');
  server = await startFakeKeycloak();
  allRoles = [...server.roles];
});
beforeEach(() => vi.stubEnv('REQUIRE_ADMIN_MFA', 'true'));
afterEach(() => {
  vi.unstubAllEnvs();
  server.failing = {};
  server.roles = [...allRoles];
  server.requests.length = 0;
  logged.length = 0;
});
afterAll(async () => {
  await server.close();
  await t.close();
});

const PASSWORD = { type: 'password', value: 'correct horse', temporary: false };

/** Someone who has signed in, and their account on the sign-in server. */
async function someone(account: Partial<FakeKeycloak['users'][number]> = {}) {
  const email = `later${++made}@example.org`;
  const signInId = crypto.randomUUID();
  const id = await seedSignedIn(t, org, { email, externalId: signInId });
  const user = {
    id: signInId,
    username: email,
    email,
    emailVerified: true,
    enabled: true,
    credentials: [PASSWORD],
    links: [],
    roles: ['default-roles-lms'],
    ...account,
  };
  server.users.push(user);
  return { id, email, user };
}

function api(accountTimeoutMs = 2000, on = true) {
  const accounts = keycloakAccounts(server.settings, {
    http: fetchHttp(),
    log: (entry) => logged.push(entry),
  });
  const setup = inviteSetup({ accountTimeoutMs, ...(on ? { accounts } : {}) });
  return request(
    testApp((routes) => registerPeopleRoutes(routes, () => t.db, setup), signedInAs(owner)).app,
  );
}

const give = async (id: string, role: string, app = api()) => {
  const res = await app.put(`/people/${id}/roles/${role}`);
  expect(res.status).toBe(200);
  return PersonRoleGiven.parse(res.body);
};
const wrote = () => server.requests.filter((line) => /^(POST|PUT) \/admin/.test(line));

describe('a role that needs a one-time code, given to someone with an account', () => {
  it.each(['admin', 'it_admin', 'auditor'])('has sign-in ask them for one: %s', async (role) => {
    const { id, email, user } = await someone();

    const given = await give(id, role);

    expect(given.signInCode).toEqual({ state: 'asked', serverRole: SERVER_ROLE });
    expect(user.roles).toEqual(['default-roles-lms', SERVER_ROLE]);
    expect(user.credentials).toEqual([PASSWORD]);
    expect(JSON.stringify(logged)).not.toContain(email);
  });

  it.each(ROLES.filter((role) => role === 'manager' || role === 'author'))(
    'asks the sign-in server nothing for a role that needs none: %s',
    async (role) => {
      const { id, user } = await someone();

      expect((await give(id, role)).signInCode).toBeUndefined();
      expect(server.requests).toEqual([]);
      expect(user.roles).not.toContain(SERVER_ROLE);
    },
  );

  it('changes nothing on an install that does not manage its sign-in accounts', async () => {
    const { id, user } = await someone();

    expect((await give(id, 'admin', api(2000, false))).signInCode).toBeUndefined();
    expect(server.requests).toEqual([]);
    expect(user.roles).not.toContain(SERVER_ROLE);
  });

  it('changes nothing on an install that asks admins for no code', async () => {
    vi.stubEnv('REQUIRE_ADMIN_MFA', 'false');
    const { id, user } = await someone();

    expect((await give(id, 'admin')).signInCode).toBeUndefined();
    expect(server.requests).toEqual([]);
    expect(user.roles).not.toContain(SERVER_ROLE);
  });

  it('works again for someone who holds it, and writes nothing twice', async () => {
    const { id } = await someone();
    await give(id, 'admin');
    server.requests.length = 0;

    expect((await give(id, 'admin')).signInCode?.state).toBe('asked');
    expect(wrote()).toEqual([]);
  });

  it.each([
    ['only a school signs in', []],
    ['has a password too', [PASSWORD]],
  ])(
    'leaves an account a school is linked to for a person to check: %s',
    async (_, credentials) => {
      const { id, user } = await someone({ links: [{ identityProvider: 'school' }], credentials });

      const given = await give(id, 'admin');

      expect(given.signInCode?.state).toBe('check_device');
      expect(given.roles.map(({ role }) => role)).toEqual(['admin']);
      expect(user.roles).not.toContain(SERVER_ROLE);
      expect(wrote()).toEqual([]);
    },
  );

  it('has nothing left to say for a linked account that was checked and given it by hand', async () => {
    const { id } = await someone({
      links: [{ identityProvider: 'school' }],
      roles: [SERVER_ROLE],
    });

    expect((await give(id, 'auditor')).signInCode?.state).toBe('asked');
  });

  it('finds someone by their own sign-in when their address there has changed', async () => {
    const { id, email, user } = await someone();
    user.email = `new-${email}`;
    const other = await someone({ email });

    expect((await give(id, 'admin')).signInCode?.state).toBe('asked');
    expect(user.roles).toContain(SERVER_ROLE);
    expect(other.user.roles).not.toContain(SERVER_ROLE);
  });

  it('gives nobody else the role when the account they sign in with is gone', async () => {
    const { id, email, user } = await someone();
    server.users.splice(server.users.indexOf(user), 1);
    const other = await someone({ email });

    expect((await give(id, 'admin')).signInCode?.state).toBe('unconfirmed');
    expect(other.user.roles).not.toContain(SERVER_ROLE);
    expect(wrote()).toEqual([]);
  });

  it('finds someone who has not signed in yet by their address', async () => {
    const { user, email } = await someone();
    const id = await seedSignedIn(t, org, {
      email: `first-${email}`,
      externalId: null,
      status: 'invited',
    });
    user.email = `first-${email}`;

    expect((await give(id, 'admin')).signInCode?.state).toBe('asked');
    expect(user.roles).toContain(SERVER_ROLE);
  });

  it('gives a school account nothing when only the question about links fails', async () => {
    const { id, user } = await someone({ links: [{ identityProvider: 'school' }] });
    server.failing.linksStatus = 500;

    expect((await give(id, 'admin')).signInCode?.state).toBe('unconfirmed');
    expect(server.requests.at(-1)).toMatch(/federated-identity$/);
    expect(user.roles).not.toContain(SERVER_ROLE);
    expect(wrote()).toEqual([]);
  });

  it('makes no account for someone who has none', async () => {
    const id = await seedSignedIn(t, org, {
      email: `none${++made}@example.org`,
      externalId: null,
      status: 'invited',
    });

    expect((await give(id, 'admin')).signInCode?.state).toBe('no_account');
    expect(wrote()).toEqual([]);
  });

  it.each([
    ['answers with an error', () => (server.failing.status = 500)],
    ['refuses the role', () => (server.failing.roleStatus = 403)],
    ['has no such role', () => (server.roles = [])],
    ['does not answer in time', () => (server.failing.hang = true)],
  ])('still gives the role when the sign-in server %s', async (_, fail) => {
    const { id, user } = await someone();
    fail();

    const given = await give(id, 'admin', api(150));

    expect(given.signInCode).toEqual({ state: 'unconfirmed', serverRole: SERVER_ROLE });
    expect(await roleRows(t, id)).toEqual([{ role: 'admin', source: 'manual' }]);
    expect(user.roles).not.toContain(SERVER_ROLE);
  });

  it('leaves the code on when the role is taken away', async () => {
    const { id, user } = await someone();
    await give(id, 'admin');
    server.requests.length = 0;

    expect((await api().delete(`/people/${id}/roles/admin`)).status).toBe(200);
    expect(user.roles).toContain(SERVER_ROLE);
    expect(server.requests).toEqual([]);
  });

  it('asks the sign-in server nothing when the role was refused', async () => {
    const other = await seedOrganisation(t.db);
    const stranger = await seedSignedIn(t, other);

    expect((await api().put(`/people/${stranger}/roles/admin`)).status).toBe(404);
    expect(server.requests).toEqual([]);
  });
});
