import { type Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBody, INVITE_ACCEPTED, InvitePasswordResponse, type Role } from '@open-lms/contracts';
import {
  anAddress,
  as,
  changeInvite,
  GONE,
  inviteApp,
  inviteRows,
  mailTo,
  openInviteWorld,
  tokenIn,
  type InviteWorld,
} from '../../__tests__/invites.js';
import { giveRoleRow } from '../../__tests__/people.js';
import { loadPrincipal } from '../../auth/principal.js';
import { type LogEntry } from '../../http/request-context.js';
import { noAccounts, type SignInAccounts } from '../../invites/accounts.js';
import {
  startFakeKeycloak,
  type FakeKeycloak,
} from '../../sign-in-accounts/__tests__/fake-server.js';
import { fetchHttp } from '../../sign-in-accounts/http.js';
import { keycloakAccounts } from '../../sign-in-accounts/keycloak.js';

const PASSWORD = 'correct horse battery';
const OTHER = 'another long password';
const MINUTE_MS = 60_000;

let w: InviteWorld;
let server: FakeKeycloak;
let accounts: SignInAccounts;
/** One app for the tests of a block, so the tries it counts are kept between requests. */
let app: Express;
const everything: LogEntry[] = [];
const secrets: string[] = [];

beforeAll(async () => {
  w = await openInviteWorld();
  server = await startFakeKeycloak();
  accounts = keycloakAccounts(server.settings, {
    http: fetchHttp(),
    log: (entry) => w.logged.push(entry),
  });
});

beforeEach(() => {
  vi.stubEnv('REQUIRE_ADMIN_MFA', 'true');
  w.logged.length = 0;
  server.requests.length = 0;
  server.failing = {};
  server.rules.minLength = 0;
  app = inviteApp(w, undefined, { accounts });
});

afterEach(() => {
  vi.unstubAllEnvs();
  everything.push(...w.logged);
});

afterAll(async () => {
  await server.close();
  await w.close();
});

/** Invites one new address on an install that makes accounts, and reads the mailed token. */
async function invited(role?: Role) {
  const email = anAddress();
  const res = await as(w, w.itAdmin, { accounts })
    .post('/invites')
    .send({ emails: [email], ...(role ? { role } : {}) });
  const personId = (res.body as { results: { personId: string }[] }).results[0].personId;
  const token = tokenIn(mailTo(w, email));
  secrets.push(email, token);
  server.requests.length = 0;
  w.logged.length = 0;
  return { email, personId, token };
}

const choose = (token: string, password: unknown = PASSWORD, on: Express = app) =>
  request(on).post(`/invites/open/${token}/password`).send({ password });
const open = (token: string) => request(app).get(`/invites/open/${token}`);
const errorOf = (body: unknown) => ErrorBody.parse(body).error;
const passwordOf = (email: string) => server.userOf(email)?.credentials ?? [];
const resets = () => server.requests.filter((asked) => asked.endsWith('/reset-password'));
const signIn = (email: string) =>
  loadPrincipal(
    w.t.db,
    { subject: `subject-${crypto.randomUUID()}`, email, emailVerified: true },
    () => undefined,
  );

describe('POST /invites/open/:token/password', () => {
  it('sets the first password of the invited person’s account, without a sign-in', async () => {
    const first = await invited();
    const before = await open(first.token);

    const res = await choose(first.token);

    expect(before.body.account).toBe('needs_password');
    expect(res.status).toBe(200);
    expect(InvitePasswordResponse.parse(res.body)).toEqual(res.body);
    expect(res.body).toEqual({ account: 'ready' });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(passwordOf(first.email)).toEqual([
      { type: 'password', value: PASSWORD, temporary: false },
    ]);
    expect((await open(first.token)).body.account).toBe('ready');
  });

  it('keeps a password as typed, spaces and all', async () => {
    const first = await invited();

    await choose(first.token, `  ${PASSWORD}  `);

    expect(passwordOf(first.email)[0].value).toBe(`  ${PASSWORD}  `);
  });

  it('refuses a second password: the link cannot replace the first', async () => {
    const first = await invited();
    await choose(first.token);

    const again = await choose(first.token, OTHER);

    expect(again.status).toBe(409);
    expect(errorOf(again.body)).toMatchObject({
      code: 'conflict',
      details: [{ path: 'account', message: 'ready' }],
    });
    expect(passwordOf(first.email)).toEqual([
      { type: 'password', value: PASSWORD, temporary: false },
    ]);
    expect(resets()).toHaveLength(1);
  });

  it('refuses an account that already had a password before the invite', async () => {
    const first = await invited();
    const account = server.userOf(first.email);
    account?.credentials.push({ type: 'password', value: 'set by hand', temporary: true });

    const res = await choose(first.token);

    expect(res.status).toBe(409);
    expect(errorOf(res.body).details).toEqual([{ path: 'account', message: 'ready' }]);
    expect(passwordOf(first.email)).toMatchObject([{ value: 'set by hand' }]);
  });

  it('logs that the password was set, by ids alone', async () => {
    const first = await invited();

    await choose(first.token);

    const [row] = await inviteRows(w, first.personId);
    expect(w.logged).toEqual([
      {
        level: 'info',
        msg: 'invite password set',
        personId: first.personId,
        inviteId: row.id,
        reqId: expect.any(String),
      },
    ]);
  });
});

describe('POST /invites/open/:token/password with a link that does not work', () => {
  it.each([
    ['ran out', (id: string) => changeInvite(w, id, { expiresAt: new Date(Date.now() - 1000) })],
    [
      'was cancelled',
      (id: string) =>
        as(w)
          .post(`/people/${id}/invite/cancel`)
          .then(() => undefined),
    ],
  ])(
    'answers as opening it does for one that %s, and asks the sign-in server nothing',
    async (_what, end) => {
      const first = await invited();
      await end(first.personId);

      const res = await choose(first.token);

      expect(res.status).toBe(404);
      expect(errorOf(res.body)).toMatchObject({ code: 'not_found', message: GONE });
      expect(errorOf(res.body)).not.toHaveProperty('details');
      expect(server.requests).toEqual([]);
      expect(passwordOf(first.email)).toEqual([]);
    },
  );

  it.each([
    ['never existed', () => 'never-made'],
    [
      'is the hash of a real one',
      async () => (await inviteRows(w, (await invited()).personId))[0].tokenHash,
    ],
    ['is a real one cut short', async () => (await invited()).token.slice(0, -1)],
  ])('answers 404 for one that %s', async (_what, token) => {
    const res = await choose(await token());

    expect(res.status).toBe(404);
    expect(errorOf(res.body)).toMatchObject({ code: 'not_found', message: GONE });
    expect(server.requests).toEqual([]);
  });

  it('says so for one whose invite was accepted, and sets nothing', async () => {
    const first = await invited();
    await signIn(first.email);

    const res = await choose(first.token);

    expect(res.status).toBe(404);
    expect(errorOf(res.body)).toMatchObject({ code: 'not_found', details: [INVITE_ACCEPTED] });
    expect(server.requests).toEqual([]);
    expect(passwordOf(first.email)).toEqual([]);
  });

  it('stops working once the invite is sent again: only the new link sets the password', async () => {
    const first = await invited();
    await changeInvite(w, first.personId, { lastSentAt: new Date(Date.now() - 2 * MINUTE_MS) });
    await as(w, w.admin, { accounts }).post(`/people/${first.personId}/invite/resend`);
    const next = tokenIn(mailTo(w, first.email));
    secrets.push(next);

    const old = await choose(first.token);
    const fresh = await choose(next);

    expect([old.status, fresh.status]).toEqual([404, 200]);
    expect(server.users.filter((user) => user.email === first.email)).toHaveLength(1);
  });
});

describe('POST /invites/open/:token/password with a password that is refused', () => {
  it('names the rule of the sign-in server under the password, and never repeats the password', async () => {
    const first = await invited();
    server.rules.minLength = 40;

    const res = await choose(first.token);

    expect(res.status).toBe(400);
    expect(errorOf(res.body)).toMatchObject({
      code: 'validation_failed',
      details: [{ path: 'body.password', message: 'Invalid password: minimum length 40.' }],
    });
    expect(JSON.stringify(res.body)).not.toContain(PASSWORD);
    expect(passwordOf(first.email)).toEqual([]);
  });

  it('takes a better one afterwards', async () => {
    const first = await invited();
    server.rules.minLength = 40;
    await choose(first.token);
    server.rules.minLength = 0;

    expect((await choose(first.token)).status).toBe(200);
  });

  it.each([
    ['shorter than eight characters', { password: 'seven77' }],
    ['longer than the most', { password: 'x'.repeat(129) }],
    ['not text', { password: 12345678 }],
    ['missing', {}],
    ['sent with a field the shape does not name', { password: PASSWORD, email: 'x@example.org' }],
  ])(
    'answers 400 under the password for one that is %s, before anything is asked',
    async (_what, body) => {
      const first = await invited();

      const res = await request(app).post(`/invites/open/${first.token}/password`).send(body);

      expect(res.status).toBe(400);
      expect(errorOf(res.body).code).toBe('validation_failed');
      expect(errorOf(res.body).details?.[0].path).toMatch(/^body/);
      expect(server.requests).toEqual([]);
    },
  );

  it('answers 400 for a body that is not JSON, and for a token longer than any link', async () => {
    const first = await invited();

    const notJson = await request(app)
      .post(`/invites/open/${first.token}/password`)
      .set('content-type', 'application/json')
      .send('{"password":');
    const tooLong = await choose('x'.repeat(201));

    expect([notJson.status, errorOf(notJson.body).code]).toEqual([400, 'bad_json']);
    expect([tooLong.status, errorOf(tooLong.body).code]).toEqual([400, 'validation_failed']);
  });
});

describe('POST /invites/open/:token/password when no password can be chosen', () => {
  it.each([
    ['makes no accounts', noAccounts],
    ['makes accounts another way', { ensureFor: () => Promise.resolve() }],
  ])('answers 409, as none, on an install that %s', async (_what, others) => {
    const first = await invited();
    const off = inviteApp(w, undefined, { accounts: others });

    const res = await choose(first.token, PASSWORD, off);

    expect(res.status).toBe(409);
    expect(errorOf(res.body)).toMatchObject({
      code: 'conflict',
      details: [{ path: 'account', message: 'none' }],
    });
    expect(server.requests).toEqual([]);
    expect(passwordOf(first.email)).toEqual([]);
  });

  it('still answers 404 there for a link that does not work', async () => {
    const off = inviteApp(w, undefined, { accounts: noAccounts });

    expect((await choose('never-made', PASSWORD, off)).status).toBe(404);
  });

  it('answers 409, as none, when the sign-in server has no account for the person', async () => {
    const first = await invited();
    server.users.splice(server.users.indexOf(server.userOf(first.email) as never), 1);

    const res = await choose(first.token);

    expect(res.status).toBe(409);
    expect(errorOf(res.body).details).toEqual([{ path: 'account', message: 'none' }]);
    expect(resets()).toEqual([]);
  });

  it('answers 503 when the sign-in server fails, changes nothing, and works when it is back', async () => {
    const first = await invited();
    server.failing = { status: 503 };

    const down = await choose(first.token);
    server.failing = {};
    const back = await choose(first.token);

    expect(down.status).toBe(503);
    expect(errorOf(down.body)).toMatchObject({ code: 'auth_unavailable' });
    expect(errorOf(down.body)).not.toHaveProperty('details');
    expect(back.status).toBe(200);
    expect(passwordOf(first.email)).toHaveLength(1);
  });
});

// The sign-in server asks only an account with its admin role for a one-time code, and the API
// gives an admin their role only after one. So that role is there before any password is.
describe('POST /invites/open/:token/password for someone invited as an admin', () => {
  const rolesOf = (email: string) => server.userOf(email)?.roles ?? [];
  const order = () => server.requests.map((asked) => asked.split('/').at(-1));

  it.each(['admin', 'it_admin', 'auditor'] as const)(
    'finds the role on the account of an %s, from the invite',
    async (role) => {
      const first = await invited(role);
      const before = { roles: rolesOf(first.email), credentials: passwordOf(first.email) };

      const res = await choose(first.token);

      expect(before).toEqual({ roles: ['default-roles-lms', 'lms-admin'], credentials: [] });
      expect(res.status).toBe(200);
      expect(server.requests.filter((asked) => asked.startsWith('POST'))).toEqual([]);
      expect(passwordOf(first.email)).toHaveLength(1);
    },
  );

  it.each(['manager', 'author'] as const)('gives no such role to a %s', async (role) => {
    const first = await invited(role);

    await choose(first.token);

    expect(rolesOf(first.email)).toEqual(['default-roles-lms']);
  });

  it('sets the password without that role when no code is asked for', async () => {
    vi.stubEnv('REQUIRE_ADMIN_MFA', 'false');
    const first = await invited('admin');

    const res = await choose(first.token);

    expect(res.status).toBe(200);
    expect(passwordOf(first.email)).toHaveLength(1);
    expect(rolesOf(first.email)).toEqual(['default-roles-lms']);
  });

  it('gives the role first when the invite could not', async () => {
    server.failing = { roleStatus: 500 };
    const first = await invited('admin');
    server.failing = {};

    const res = await choose(first.token);

    expect(res.status).toBe(200);
    expect(rolesOf(first.email)).toContain('lms-admin');
    expect(order().indexOf('realm')).toBeGreaterThan(-1);
    expect(order().lastIndexOf('realm')).toBeLessThan(order().indexOf('reset-password'));
  });

  it('gives the role first to someone who became an admin after they were invited', async () => {
    const first = await invited();
    await giveRoleRow(w.t, w.org, first.personId, 'admin');

    const res = await choose(first.token);

    expect(res.status).toBe(200);
    expect(rolesOf(first.email)).toContain('lms-admin');
    expect(order().lastIndexOf('realm')).toBeLessThan(order().indexOf('reset-password'));
  });

  it('sets no password while the role cannot be given, and says to try again', async () => {
    server.failing = { roleStatus: 403 };
    const first = await invited('it_admin');

    const res = await choose(first.token);
    const [row] = await inviteRows(w, first.personId);

    expect(res.status).toBe(503);
    expect(errorOf(res.body).code).toBe('auth_unavailable');
    expect(resets()).toEqual([]);
    expect(passwordOf(first.email)).toEqual([]);
    expect((await open(first.token)).body.account).toBe('needs_password');
    expect(w.logged).toContainEqual({
      level: 'warn',
      msg: 'invite account role failed',
      personId: first.personId,
      reason: 'status',
      step: 'role',
      status: 403,
    });
    expect(row.acceptedAt).toBeNull();
  });
});

describe('POST /invites/open/:token/password, tried too often', () => {
  const capped = () =>
    inviteApp(w, undefined, { accounts, passwordTries: { most: 3, windowMs: 15 * MINUTE_MS } });

  it('refuses the tries after the most, even one with a good password', async () => {
    const first = await invited();
    const on = capped();
    server.rules.minLength = 40;
    const tries = [];
    for (let n = 0; n < 3; n += 1) {
      tries.push((await choose(first.token, PASSWORD, on)).status);
    }
    server.rules.minLength = 0;
    server.requests.length = 0;

    const over = await choose(first.token, PASSWORD, on);

    expect(tries).toEqual([400, 400, 400]);
    expect(over.status).toBe(429);
    expect(errorOf(over.body).code).toBe('too_many_requests');
    expect(server.requests).toEqual([]);
    expect(passwordOf(first.email)).toEqual([]);
  });

  it('counts each invite on its own', async () => {
    const [first, second] = [await invited(), await invited()];
    const on = capped();
    server.rules.minLength = 40;
    for (let n = 0; n < 4; n += 1) {
      await choose(first.token, PASSWORD, on);
    }
    server.rules.minLength = 0;

    expect((await choose(second.token, PASSWORD, on)).status).toBe(200);
  });

  it('does not count a link that does not work, or input that is not valid', async () => {
    const first = await invited();
    const on = capped();
    for (let n = 0; n < 5; n += 1) {
      await choose('never-made', PASSWORD, on);
      await choose(first.token, 'short', on);
    }

    expect((await choose(first.token, PASSWORD, on)).status).toBe(200);
  });

  it('allows five tries in fifteen minutes unless told otherwise', async () => {
    const first = await invited();
    server.rules.minLength = 40;
    const statuses = [];
    for (let n = 0; n < 6; n += 1) {
      statuses.push((await choose(first.token)).status);
    }

    expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
  });

  it('sets one password when two come at the same moment', async () => {
    const first = await invited();

    const both = await Promise.all([choose(first.token, PASSWORD), choose(first.token, OTHER)]);

    const statuses = both.map((res) => res.status).sort();
    expect(statuses[0]).toBe(200);
    expect([409, 429]).toContain(statuses[1]);
    expect(resets()).toHaveLength(1);
    expect(passwordOf(first.email)).toHaveLength(1);
  });
});

describe('what POST /invites/open/:token/password writes to the log', () => {
  it('says why a password was refused, by ids and a reason', async () => {
    const first = await invited();
    await choose(first.token);
    w.logged.length = 0;

    await choose(first.token, OTHER);

    const [row] = await inviteRows(w, first.personId);
    expect(w.logged).toEqual([
      expect.objectContaining({
        level: 'info',
        msg: 'invite password refused',
        personId: first.personId,
        inviteId: row.id,
        reason: 'ready',
      }),
    ]);
  });

  it('never held an address, a token, a password or the secret, in any test above', () => {
    const written = JSON.stringify(everything);

    expect(everything.map((line) => line.msg)).toEqual(
      expect.arrayContaining(['invite password set', 'invite password refused']),
    );
    for (const secret of [
      ...secrets,
      PASSWORD,
      OTHER,
      server.settings.clientSecret,
      'fake-token',
    ]) {
      expect(written).not.toContain(secret);
    }
  });
});
