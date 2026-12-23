import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_LIMITS, ImportResponse } from '@open-lms/contracts';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { seedPrincipal } from '../../__tests__/people.js';
import { signedInAs, testApp } from '../../__tests__/test-app.js';
import { type Principal } from '../../auth/principal.js';
import { type LogEntry } from '../../http/request-context.js';
import { inviteSetup } from '../../invites/setup.js';
import {
  startFakeKeycloak,
  type FakeKeycloak,
} from '../../sign-in-accounts/__tests__/fake-server.js';
import { fetchHttp } from '../../sign-in-accounts/http.js';
import { keycloakAccounts } from '../../sign-in-accounts/keycloak.js';
import { registerPeopleRoutes } from '../people.js';

let t: OpenTestDb;
let owner: Principal;
let server: FakeKeycloak;
const logged: LogEntry[] = [];

beforeAll(async () => {
  t = await openTestDb();
  server = await startFakeKeycloak();
});
beforeEach(async () => {
  vi.stubEnv('REQUIRE_ADMIN_MFA', 'true');
  owner = await seedPrincipal(t, await seedOrganisation(t.db), 'it_admin');
});
afterEach(() => {
  vi.unstubAllEnvs();
  server.failing = {};
  server.users.length = 0;
  server.requests.length = 0;
  logged.length = 0;
});
afterAll(async () => {
  await server.close();
  await t.close();
});

function account(email: string, changes: Partial<FakeKeycloak['users'][number]> = {}) {
  const user = {
    id: crypto.randomUUID(),
    username: email,
    email,
    emailVerified: true,
    enabled: true,
    credentials: [{ type: 'password', value: 'correct horse', temporary: false }],
    links: [],
    roles: ['default-roles-lms'],
    ...changes,
  };
  server.users.push(user);
  return user;
}

async function importing(file: string, { on = true, batchMs = 5000 } = {}) {
  const log = (entry: LogEntry) => logged.push(entry);
  const accounts = keycloakAccounts(server.settings, { http: fetchHttp(), log });
  const setup = inviteSetup({ accountBatchTimeoutMs: batchMs, ...(on ? { accounts } : {}) });
  const { app } = testApp(
    (routes) => registerPeopleRoutes(routes, () => t.db, setup),
    signedInAs(owner),
  );
  const res = await request(app).post('/people/import').type('text/csv').send(file);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return ImportResponse.parse(res.body);
}
const SCHOOL = [{ identityProvider: 'school' }];
const NOBODY = { serverRole: 'lms-admin', asked: 0, noAccount: 0, people: [], more: 0 };

describe('an import that gives roles which need a one-time code', () => {
  it('has sign-in ask those with an account, and says who is left and why', async () => {
    const admin = account('admin@example.org');
    const auditor = account('auditor@example.org');
    const pupil = account('school@example.org', { links: SCHOOL });
    const manager = account('manager@example.org');

    const answer = await importing(
      [
        'email,name,role',
        'nobody@example.org,No Account,admin',
        'admin@example.org,,admin',
        'auditor@example.org,,auditor',
        'school@example.org,At School,admin',
        'manager@example.org,,manager',
      ].join('\n'),
    );

    expect(answer).toMatchObject({ added: 5, existing: 0, skipped: 0 });
    expect(answer.signInCode).toEqual({
      serverRole: 'lms-admin',
      asked: 2,
      noAccount: 1,
      people: [
        {
          id: expect.any(String),
          email: 'school@example.org',
          displayName: 'At School',
          state: 'check_device',
        },
      ],
      more: 0,
    });
    expect(admin.roles).toContain('lms-admin');
    expect(auditor.roles).toContain('lms-admin');
    expect(pupil.roles).not.toContain('lms-admin');
    expect(manager.roles).not.toContain('lms-admin');
  });

  it('gives nobody the role and says nothing of a code on an install that asks for none', async () => {
    vi.stubEnv('REQUIRE_ADMIN_MFA', 'false');
    const admin = account('plain@example.org');

    const answer = await importing('email,role\nplain@example.org,admin');

    expect(answer).toMatchObject({ added: 1 });
    expect(answer.signInCode).toBeUndefined();
    expect(admin.roles).not.toContain('lms-admin');
    expect(server.requests).toEqual([]);
  });

  it('imports everyone and calls them unconfirmed when the time for all is up', async () => {
    account('late@example.org');

    const answer = await importing('email,role\nlate@example.org,admin\nnew@example.org,', {
      batchMs: 0,
    });

    expect(answer.added).toBe(2);
    expect(answer.signInCode).toMatchObject({
      asked: 0,
      people: [{ email: 'late@example.org', state: 'unconfirmed' }],
    });
    expect(server.requests).toEqual([]);
  });

  it('names the first of very many, and counts the rest', async () => {
    const many = IMPORT_LIMITS.codesShown + 3;
    const emails = Array.from({ length: many }, (_, n) => `many${n}@example.org,admin`);

    const answer = await importing(['email,role', ...emails].join('\n'), { batchMs: 0 });

    expect(answer.signInCode?.people).toHaveLength(IMPORT_LIMITS.codesShown);
    expect(answer.signInCode?.more).toBe(3);
  });

  it('says that nobody is left, and asks nobody, when no role in the file needs a code', async () => {
    account('someone@example.org');

    const answer = await importing('email,role\nsomeone@example.org,manager');

    expect(answer.signInCode).toEqual(NOBODY);
    expect(server.requests).toEqual([]);
  });

  it('leaves it out when the install does not manage its sign-in accounts', async () => {
    account('someone@example.org');

    const answer = await importing('email,role\nsomeone@example.org,admin', { on: false });

    expect(answer).toEqual({ added: 1, existing: 0, skipped: 0 });
    expect(server.requests).toEqual([]);
  });

  it('asks for nobody who was here already', async () => {
    const file = 'email,role\ntwice@example.org,admin';
    await importing(file);
    server.requests.length = 0;

    const again = await importing(file);

    expect(again).toEqual({ added: 0, existing: 1, skipped: 0, signInCode: NOBODY });
    expect(server.requests).toEqual([]);
  });
});
