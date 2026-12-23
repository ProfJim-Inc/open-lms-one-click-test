import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBody, Overview } from '@open-lms/contracts';
import { schema, type Database, type OverviewFigures } from '@open-lms/db';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { loadPrincipal } from '../../auth/principal.js';
import { testApp } from '../../__tests__/test-app.js';
import { shortCache } from '../../overview/cache.js';
import { registerOverviewRoutes } from '../overview.js';

let t: OpenTestDb;
let org: string;
let sales: string;
let made = 0;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  sales = await seedUnit(t.db, org, { name: 'Sales' });
  const inSales = await seedPerson(t.db, org, { status: 'active' });
  await t.db
    .insert(schema.orgUnitMembers)
    .values({ organisationId: org, orgUnitId: sales, userId: inSales });
  await seedPerson(t.db, org, { status: 'active' });
  await t.db.insert(schema.courses).values({ organisationId: org, title: 'Draft' });
});

afterAll(async () => {
  await t.close();
});

beforeEach(() => vi.stubEnv('REQUIRE_ADMIN_MFA', 'true'));
afterEach(() => vi.unstubAllEnvs());

/** A person holding these roles, signed in with or without the second step. */
async function overviewOf(roles: { role: string; orgUnitId?: string }[], otpVerified: boolean) {
  const subject = `two-step-${++made}`;
  const userId = await seedPerson(t.db, org, { externalId: subject, status: 'active' });
  for (const { role, orgUnitId } of roles) {
    await t.db
      .insert(schema.roleAssignments)
      .values({ organisationId: org, userId, role, orgUnitId });
  }
  const db: Database = t.db;
  const cache = shortCache<OverviewFigures>({ keepMs: 0, maxEntries: 1 });
  const { app } = testApp(
    (api) => registerOverviewRoutes(api, () => db, cache),
    () => loadPrincipal(db, { subject, emailVerified: false, otpVerified }),
  );
  return request(app).get('/admin/overview');
}

describe('GET /admin/overview where admins must sign in with a second step', () => {
  it('refuses an admin who signed in with a password only', async () => {
    const res = await overviewOf([{ role: 'admin' }], false);
    expect(res.status).toBe(403);
    expect(ErrorBody.parse(res.body).error.code).toBe('forbidden');
  });

  it('gives an admin who took the second step the whole organisation', async () => {
    const overview = Overview.parse((await overviewOf([{ role: 'admin' }], true)).body);
    expect(overview.people).toMatchObject({ state: 'ready', covers: { units: 'all' } });
    expect(overview.courses).toMatchObject({ state: 'ready' });
  });

  it('leaves a password-only admin what their other roles give, and no more', async () => {
    const res = await overviewOf([{ role: 'admin' }, { role: 'manager', orgUnitId: sales }], false);
    const overview = Overview.parse(res.body);
    expect(overview.people).toEqual({
      state: 'ready',
      covers: { units: [sales] },
      figures: { active: 1, invited: 0, deactivated: 0 },
    });
    expect(overview.learning).toMatchObject({ state: 'ready', covers: { units: [sales] } });
    expect(overview.courses).toEqual({ state: 'not_permitted' });
  });

  it('keeps an author the courses on a password-only session', async () => {
    const res = await overviewOf([{ role: 'admin' }, { role: 'author' }], false);
    const overview = Overview.parse(res.body);
    expect(overview.people).toEqual({ state: 'not_permitted' });
    expect(overview.courses).toEqual({
      state: 'ready',
      covers: { units: 'all' },
      figures: { published: 0, draft: 1 },
    });
  });
});
