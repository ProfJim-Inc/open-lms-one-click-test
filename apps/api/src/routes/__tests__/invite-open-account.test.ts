import { type Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { type InviteAccount, type Role } from '@open-lms/contracts';
import {
  anAddress,
  as,
  changeInvite,
  inviteApp,
  inviteRows,
  mailTo,
  openInviteWorld,
  tokenIn,
  type InviteWorld,
} from '../../__tests__/invites.js';
import { loadPrincipal } from '../../auth/principal.js';
import { noAccounts, type InvitedPerson, type SignInAccounts } from '../../invites/accounts.js';
import {
  startFakeKeycloak,
  type FakeKeycloak,
} from '../../sign-in-accounts/__tests__/fake-server.js';
import { fetchHttp } from '../../sign-in-accounts/http.js';
import { keycloakAccounts } from '../../sign-in-accounts/keycloak.js';

const PASSWORD = 'correct horse battery';
const CREATE = 'POST /admin/realms/lms/users';

let w: InviteWorld;
let server: FakeKeycloak;
let accounts: SignInAccounts;
let app: Express;

// Each API process keeps its own token and its own work under way.
const accountsOfOneProcess = (): SignInAccounts =>
  keycloakAccounts(server.settings, { http: fetchHttp(), log: (entry) => w.logged.push(entry) });

beforeAll(async () => {
  w = await openInviteWorld();
  server = await startFakeKeycloak();
  accounts = accountsOfOneProcess();
});

beforeEach(() => {
  vi.stubEnv('REQUIRE_ADMIN_MFA', 'true');
  server.failing = {};
  app = inviteApp(w, undefined, { accounts });
});

afterEach(() => vi.unstubAllEnvs());

afterAll(async () => {
  await server.close();
  await w.close();
});

/** Invites one address while the sign-in server is as `failing` says, then puts it right. */
async function invitedWhile(failing: FakeKeycloak['failing'], role?: Role) {
  const email = anAddress();
  server.failing = failing;
  const res = await as(w, w.itAdmin, { accounts })
    .post('/invites')
    .send({ emails: [email], ...(role ? { role } : {}) });
  const personId = (res.body as { results: { personId: string }[] }).results[0].personId;
  const token = tokenIn(mailTo(w, email));
  server.failing = {};
  server.requests.length = 0;
  w.logged.length = 0;
  return { email, personId, token };
}

const DOWN = { status: 503 };
const open = (token: string, on: Express = app) => request(on).get(`/invites/open/${token}`);
const choose = (token: string) =>
  request(app).post(`/invites/open/${token}/password`).send({ password: PASSWORD });
const creates = () => server.requests.filter((asked) => asked === CREATE);
const accountsOf = (email: string) => server.users.filter((user) => user.email === email);
const messages = () => w.logged.map((line) => line.msg);

// An invite that went out while the sign-in server was down, slow or skipped left the person a
// link and no account. The admin's invite is what allows the account: the link finishes it.
describe('GET /invites/open/:token for an invite whose account could not be made', () => {
  it('makes the account, so the person can choose a password and sign in', async () => {
    const first = await invitedWhile(DOWN);
    const before = accountsOf(first.email);

    const opened = await open(first.token);
    const made = structuredClone(accountsOf(first.email));
    const chosen = await choose(first.token);
    const principal = await loadPrincipal(
      w.t.db,
      { subject: made[0].id, email: first.email, emailVerified: true },
      () => undefined,
    );

    expect(before).toEqual([]);
    expect(opened.status).toBe(200);
    expect(opened.body).toMatchObject({ email: first.email, account: 'needs_password' });
    expect(made).toMatchObject([
      { username: first.email, emailVerified: true, enabled: true, credentials: [] },
    ]);
    expect(chosen.body).toEqual({ account: 'ready' });
    expect(principal.id).toBe(first.personId);
    expect((await inviteRows(w, first.personId))[0].acceptedAt).toBeInstanceOf(Date);
  });

  it('gives an invited admin’s account its role there too, before any password', async () => {
    const admin = await invitedWhile(DOWN, 'admin');

    const opened = await open(admin.token);
    const made = structuredClone(accountsOf(admin.email));
    server.requests.length = 0;
    const chosen = await choose(admin.token);

    expect(opened.body.account).toBe('needs_password');
    expect(made).toMatchObject([{ roles: ['default-roles-lms', 'lms-admin'], credentials: [] }]);
    expect(chosen.status).toBe(200);
    expect(server.requests.filter((asked) => asked.startsWith('POST'))).toEqual([]);
  });

  it('logs that the link finished the account, by ids alone', async () => {
    const first = await invitedWhile(DOWN);

    await open(first.token);

    const [row] = await inviteRows(w, first.personId);
    expect(w.logged).toContainEqual(
      expect.objectContaining({
        level: 'info',
        msg: 'invite account made on open',
        personId: first.personId,
        inviteId: row.id,
      }),
    );
    expect(JSON.stringify(w.logged)).not.toContain(first.email);
    expect(JSON.stringify(w.logged)).not.toContain(first.token);
  });

  it('makes one account when the link is opened twice at the same moment', async () => {
    const first = await invitedWhile(DOWN);

    const both = await Promise.all([open(first.token), open(first.token), open(first.token)]);

    expect(both.map((res) => res.status)).toEqual([200, 200, 200]);
    expect(both.map((res) => res.body.account)).toEqual(Array(3).fill('needs_password'));
    expect(accountsOf(first.email)).toHaveLength(1);
    expect(creates()).toHaveLength(1);
  });

  it('asks for nothing to be made once the account is there', async () => {
    const first = await invitedWhile(DOWN);
    await open(first.token);
    server.requests.length = 0;

    await open(first.token);
    await open(first.token);

    expect(server.requests.filter((asked) => !asked.startsWith('GET'))).toEqual([]);
  });

  it('still opens the page, as none, while the sign-in server is down, and makes it later', async () => {
    const first = await invitedWhile(DOWN);
    server.failing = DOWN;

    const down = await open(first.token);
    server.failing = {};
    const back = await open(first.token);

    expect([down.status, down.body.account]).toEqual([200, 'none']);
    expect(back.body.account).toBe('needs_password');
    expect(accountsOf(first.email)).toHaveLength(1);
  });

  it('answers none, and says why in the log, when the account cannot be made', async () => {
    const first = await invitedWhile(DOWN);
    server.failing = { createStatus: 500 };

    const res = await open(first.token);

    expect([res.status, res.body.account]).toEqual([200, 'none']);
    expect(accountsOf(first.email)).toEqual([]);
    expect(w.logged).toContainEqual(
      expect.objectContaining({
        level: 'warn',
        msg: 'invite account failed',
        personId: first.personId,
        reason: 'ERROR',
      }),
    );
    expect(messages()).not.toContain('invite account made on open');
    expect(JSON.stringify(w.logged)).not.toContain(first.email);
  });

  it('never changes an account that was there all along', async () => {
    const first = await invitedWhile({});
    await choose(first.token);
    const before = structuredClone(accountsOf(first.email));
    server.requests.length = 0;

    const res = await open(first.token);

    expect(res.body.account).toBe('ready');
    expect(server.requests.filter((asked) => !asked.startsWith('GET'))).toEqual([]);
    expect(accountsOf(first.email)).toEqual(before);
  });
});

describe('GET /invites/open/:token with a link that does not work', () => {
  it.each([
    ['ran out', (id: string) => changeInvite(w, id, { expiresAt: new Date(Date.now() - 1000) })],
    [
      'was cancelled',
      (id: string) =>
        as(w)
          .post(`/people/${id}/invite/cancel`)
          .then(() => undefined),
    ],
    [
      'was replaced by a newer one',
      (id: string) => changeInvite(w, id, { tokenHash: 'a'.repeat(64) }),
    ],
  ])('makes no account and asks the sign-in server nothing for one that %s', async (_what, end) => {
    const first = await invitedWhile(DOWN);
    await end(first.personId);

    const res = await open(first.token);

    expect(res.status).toBe(404);
    expect(server.requests).toEqual([]);
    expect(accountsOf(first.email)).toEqual([]);
  });

  it('makes no account for a link nobody was given', async () => {
    server.requests.length = 0;

    const res = await open('never-made');

    expect(res.status).toBe(404);
    expect(server.requests).toEqual([]);
  });

  it('makes no account for one whose invite was accepted', async () => {
    const first = await invitedWhile(DOWN);
    await loadPrincipal(
      w.t.db,
      { subject: `subject-${crypto.randomUUID()}`, email: first.email, emailVerified: true },
      () => undefined,
    );

    const res = await open(first.token);

    expect(res.status).toBe(404);
    expect(server.requests).toEqual([]);
  });
});

describe('GET /invites/open/:token on an install that makes no accounts', () => {
  it.each([
    ['makes none', noAccounts],
    ['makes them another way', { ensureFor: () => Promise.reject(new Error('never asked')) }],
  ])('makes nothing and asks nothing when it %s', async (_what, others) => {
    const first = await invitedWhile(DOWN);

    const res = await open(first.token, inviteApp(w, undefined, { accounts: others }));

    expect([res.status, res.body.account]).toEqual([200, 'none']);
    expect(server.requests).toEqual([]);
    expect(messages()).not.toContain('invite account failed');
  });
});

// Accounts that keep what they were asked, with a state a test sets and a making it can slow.
function slowAccounts(
  make: (person: InvitedPerson) => Promise<void>,
  read: () => Promise<void> = () => Promise.resolve(),
) {
  const kept = { state: 'none' as InviteAccount, ensured: 0 };
  const stub: SignInAccounts = {
    ensureFor: async (person) => {
      kept.ensured += 1;
      await make(person);
      kept.state = 'needs_password';
    },
    firstPassword: {
      stateOf: () => read().then(() => kept.state),
      choose: () => Promise.reject(new Error('not asked here')),
    },
  };
  return { kept, stub };
}

describe('GET /invites/open/:token, held to what one invite may ask for', () => {
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  // Work that never ends: an answer at all shows that nobody waits for it, on any machine.
  const never = () => new Promise<never>(() => undefined);

  it('makes the account once however many open the link while it is being made', async () => {
    const first = await invitedWhile(DOWN);
    const { kept, stub } = slowAccounts(() => sleep(150));
    const on = inviteApp(w, undefined, { accounts: stub });

    const answers = await Promise.all(Array.from({ length: 12 }, () => open(first.token, on)));

    expect(answers.map((res) => res.status)).toEqual(Array(12).fill(200));
    expect(answers.map((res) => res.body.account)).toEqual(Array(12).fill('needs_password'));
    expect(kept.ensured).toBe(1);
  });

  it('makes one account when two API processes are asked at the same moment', async () => {
    const first = await invitedWhile(DOWN);
    const other = inviteApp(w, undefined, { accounts: accountsOfOneProcess() });

    const both = await Promise.all([open(first.token), open(first.token, other)]);

    expect(both.map((res) => res.body.account)).toEqual(['needs_password', 'needs_password']);
    expect(accountsOf(first.email)).toHaveLength(1);
  });

  it('waits no longer than one account may take, and answers none', async () => {
    const first = await invitedWhile(DOWN);
    const { stub } = slowAccounts(never);
    const on = inviteApp(w, undefined, { accounts: stub, accountTimeoutMs: 100 });

    const res = await open(first.token, on);

    expect([res.status, res.body.account]).toEqual([200, 'none']);
    // The page and the making each keep the time, so the answer can come just before the log line.
    await vi.waitFor(() =>
      expect(w.logged).toContainEqual(
        expect.objectContaining({
          msg: 'invite account failed',
          personId: first.personId,
          reason: 'DEADLINE',
        }),
      ),
    );
  });

  it('answers none in its time when the account is slow to read, and starts making nothing', async () => {
    const first = await invitedWhile(DOWN);
    const { kept, stub } = slowAccounts(() => Promise.resolve(), never);
    const on = inviteApp(w, undefined, { accounts: stub, accountTimeoutMs: 100 });

    const res = await open(first.token, on);

    expect([res.status, res.body.account]).toEqual([200, 'none']);
    expect(kept.ensured).toBe(0);
    expect(messages()).toContain('invite account check failed');
  });
});
