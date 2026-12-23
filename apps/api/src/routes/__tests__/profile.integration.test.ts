import { ErrorBody } from '@open-lms/contracts';
import { schema, type Database } from '@open-lms/db';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { createLogger } from '@open-lms/logger';
import { captureLogs } from '@open-lms/logger/testing';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AUDIENCE,
  ISSUER,
  startIdentityProvider,
  type FakeIdentityProvider,
} from '../../__tests__/identity-provider.js';
import { PERSON, signedInAs } from '../../__tests__/test-app.js';
import { createApp, type AppOptions } from '../../app.js';
import { createAuthenticate } from '../../auth/authenticate.js';
import { loadPrincipal } from '../../auth/principal.js';
import { createTokenVerifier } from '../../auth/token.js';
import {
  addRole,
  seedAccountExecutive,
  type SeededLearner,
} from '../../modules/profile/__tests__/seed-learner.js';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const ADMIN_ROUTE = '/admin/learners/:userId/profile';

let idp: FakeIdentityProvider;
let t: OpenTestDb;
let orgA: string;
let orgB: string;
let ae: SeededLearner;

function appWithLogs(options: AppOptions = {}) {
  const capture = captureLogs();
  const logger = createLogger({ service: 'api', destination: capture.stream });
  const verify = createTokenVerifier({ issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE });
  const authenticate = createAuthenticate(verify, (claims) => loadPrincipal(t.db, claims));
  const app = createApp({ db: t.db, authenticate, logger, ...options });
  return { app, lines: capture.lines };
}

/** A person who has signed in before, so their token finds them by subject. */
async function signedIn(userId: string): Promise<string> {
  const subject = `subject-${userId}`;
  await t.db.update(schema.users).set({ externalId: subject }).where(eq(schema.users.id, userId));
  return idp.token({ sub: subject });
}

async function callerWithRole(organisationId: string, role?: string, scopedToUnit = false) {
  const userId = await seedPerson(t.db, organisationId, { status: 'active' });
  const unit = scopedToUnit ? await seedUnit(t.db, organisationId) : undefined;
  if (role) {
    await addRole(t.db, organisationId, userId, role, unit);
  }
  return { userId, token: await signedIn(userId) };
}

const get = (path: string, token?: string) => {
  const req = request(appWithLogs().app).get(path);
  return token ? req.set('authorization', `Bearer ${token}`) : req;
};
const adminPath = (userId: string) => `/admin/learners/${userId}/profile`;
const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;
const withoutRequestId = (body: unknown) => {
  const { error } = ErrorBody.parse(body);
  return { ...error, requestId: undefined };
};

beforeAll(async () => {
  idp = await startIdentityProvider();
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
  ae = await seedAccountExecutive(t.db, orgA);
});

afterAll(async () => {
  await idp.close();
  await t.close();
});

describe('GET /me/profile', () => {
  it('asks to sign in when there is no token', async () => {
    const res = await get('/me/profile');
    expect(res.status).toBe(401);
    expect(codeOf(res.body)).toBe('unauthenticated');
  });

  it('turns away a signed-in person nobody added', async () => {
    const res = await get('/me/profile', await idp.token({ sub: 'stranger' }));
    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('not_registered');
  });

  it("returns the caller's own profile", async () => {
    const res = await get('/me/profile', await signedIn(ae.userId));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      userId: ae.userId,
      jobRole: { id: ae.jobRole.id, name: 'Account Executive' },
      teams: ae.teams,
      skills: [
        { skillId: ae.skills.discovery, name: 'Discovery', level: 4, target: 3, gap: -1 },
        { skillId: ae.skills.forecasting, name: 'Forecasting', level: 3 },
        { skillId: ae.skills.negotiation, name: 'Negotiation', level: 2, target: 4, gap: 2 },
        { skillId: ae.skills.objections, name: 'Objection handling', target: 3 },
      ],
      weaknesses: [ae.skills.negotiation],
      updatedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
    });
  });

  it('names a team once when a sync and an admin both placed the learner in it', async () => {
    const learner = await callerWithRole(orgA);
    const admin = await callerWithRole(orgA, 'admin');
    const team = { id: await seedUnit(t.db, orgA, { name: 'West' }), name: 'West' };
    const place = { organisationId: orgA, orgUnitId: team.id, userId: learner.userId };
    await t.db.insert(schema.orgUnitMembers).values({ ...place, source: 'hr' });
    const placed = await request(appWithLogs().app)
      .put(`/org-units/${team.id}/members/${learner.userId}`)
      .set('authorization', `Bearer ${admin.token}`);
    expect(placed.status).toBe(200);

    const res = await get('/me/profile', learner.token);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ teams: [team] });
  });

  it('is 404 when the caller is not a member of the organisation they carry', async () => {
    const caller = { ...PERSON, id: ae.userId, organisationId: orgB };
    const { app } = appWithLogs({ authenticate: signedInAs(caller) });
    const res = await request(app).get('/me/profile');
    expect(res.status).toBe(404);
    expect(codeOf(res.body)).toBe('not_found');
  });
});

describe('GET /admin/learners/:userId/profile: who may call', () => {
  it('asks to sign in when there is no token', async () => {
    expect((await get(adminPath(ae.userId))).status).toBe(401);
  });

  it.each([
    { case: 'a person with no role', role: undefined, scoped: false },
    { case: 'an author', role: 'author', scoped: false },
    { case: 'an admin of one unit only', role: 'admin', scoped: true },
  ])('is 403 for $case', async ({ role, scoped }) => {
    const caller = await callerWithRole(orgA, role, scoped);
    const res = await get(adminPath(ae.userId), caller.token);
    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('forbidden');
  });

  it('is 403 for a learner asking about themselves through the admin route', async () => {
    expect((await get(adminPath(ae.userId), await signedIn(ae.userId))).status).toBe(403);
  });

  it('is 403, not 400, for a caller without access sending a bad id', async () => {
    const caller = await callerWithRole(orgA);
    expect((await get(adminPath('not-a-uuid'), caller.token)).status).toBe(403);
  });
});

describe('GET /admin/learners/:userId/profile: answers', () => {
  it.each(['admin', 'manager', 'it_admin'])(
    'returns the learner profile to an org-wide %s',
    async (role) => {
      const caller = await callerWithRole(orgA, role);
      const res = await get(adminPath(ae.userId), caller.token);
      expect(res.status).toBe(200);
      expect(res.body.userId).toBe(ae.userId);
      expect(res.body.weaknesses).toEqual([ae.skills.negotiation]);
    },
  );

  it('is 400 for an id that is not a uuid, naming the field', async () => {
    const caller = await callerWithRole(orgA, 'admin');
    const res = await get(adminPath('not-a-uuid'), caller.token);
    expect(res.status).toBe(400);
    const { error } = ErrorBody.parse(res.body);
    expect(error.code).toBe('validation_failed');
    expect(error.details?.map((detail) => detail.path)).toEqual(['params.userId']);
  });

  it('is 404 for a learner of another organisation, the same as an unknown id', async () => {
    const otherAdmin = await callerWithRole(orgB, 'admin');
    const other = await get(adminPath(ae.userId), otherAdmin.token);
    const unknown = await get(adminPath(UNKNOWN_ID), otherAdmin.token);
    expect(other.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(withoutRequestId(other.body)).toEqual(withoutRequestId(unknown.body));
  });

  it('is 404 for a deactivated learner', async () => {
    const admin = await callerWithRole(orgA, 'admin');
    const userId = await seedPerson(t.db, orgA, {
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    const res = await get(adminPath(userId), admin.token);
    expect(res.status).toBe(404);
    expect(codeOf(res.body)).toBe('not_found');
  });
});

describe('profile routes: failures and logs', () => {
  it('answers 500 in the error shape when the database fails', async () => {
    const broken = await openTestDb();
    await broken.close();
    const caller = { ...PERSON, id: ae.userId, organisationId: orgA };
    const { app } = appWithLogs({ db: broken.db as Database, authenticate: signedInAs(caller) });
    const res = await request(app).get('/me/profile');
    expect(res.status).toBe(500);
    expect(codeOf(res.body)).toBe('internal');
  });

  it('logs the route pattern and the caller id, never names or emails', async () => {
    const admin = await callerWithRole(orgA, 'admin');
    const { app, lines } = appWithLogs();
    await request(app).get(adminPath(ae.userId)).set('authorization', `Bearer ${admin.token}`);
    expect(lines()).toEqual([
      expect.objectContaining({ msg: 'learner profile read', learnerId: ae.userId }),
      expect.objectContaining({ route: ADMIN_ROUTE, status: 200, userId: admin.userId }),
    ]);
    const all = JSON.stringify(lines());
    for (const text of ['Account Executive', 'EMEA Sales', 'Negotiation', '@example.test']) {
      expect(all).not.toContain(text);
    }
  });

  it('keeps the learner id and names out of the failure log, which holds query values', async () => {
    const broken = await openTestDb();
    await broken.close();
    const admin = { ...PERSON, organisationId: orgA };
    const { app, lines } = appWithLogs({
      db: broken.db as Database,
      authenticate: signedInAs(admin),
    });
    await request(app).get(adminPath(ae.userId));
    const all = JSON.stringify(lines());
    expect(all).toContain('request failed');
    expect(all).not.toContain(ae.userId);
    expect(all).not.toContain(PERSON.email);
  });
});
