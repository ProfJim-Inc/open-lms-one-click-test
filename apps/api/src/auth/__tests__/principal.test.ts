import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { schema } from '@open-lms/db';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { ApiError } from '../../errors.js';
import { loadPrincipal } from '../principal.js';

let t: OpenTestDb;
let org: string;
let n = 0;
const fresh = () => {
  n += 1;
  return { subject: `subject-${n}`, email: `person-${n}@example.test` };
};
const statusOf = async (id: string) => {
  const row = await t.db.query.users.findFirst({ where: (person, { eq }) => eq(person.id, id) });
  return { status: row?.status, externalId: row?.externalId };
};
const codeOf = (action: Promise<unknown>) =>
  action.then(
    () => 'let in',
    (err: unknown) => (err instanceof ApiError ? err.code : `not an ApiError: ${String(err)}`),
  );
const give = (userId: string, role: string, orgUnitId?: string) =>
  t.db.insert(schema.roleAssignments).values({ organisationId: org, userId, role, orgUnitId });

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

describe('loadPrincipal', () => {
  describe('two-step sign-in', () => {
    afterEach(() => vi.unstubAllEnvs());

    it.each(['admin', 'it_admin'])(
      'only grants %s permissions with OTP in production',
      async (role) => {
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('REQUIRE_ADMIN_MFA', undefined);
        const { subject } = fresh();
        const id = await seedPerson(t.db, org, { externalId: subject, status: 'active' });
        await give(id, role);
        const claims = { subject, emailVerified: false };

        const weak = await loadPrincipal(t.db, claims);
        expect(weak).toMatchObject({ id, roles: [], permissions: [], adminNeedsCode: 'local' });
        const school = await loadPrincipal(t.db, { ...claims, throughSchool: true });
        expect(school).toEqual({ ...weak, adminNeedsCode: 'school' });
        const strong = await loadPrincipal(t.db, { ...claims, otpVerified: true });
        expect(strong.roles).toEqual([role]);
        expect(strong).not.toHaveProperty('adminNeedsCode');
        expect(strong.permissions).toContain('people.manage');
        expect(strong.permissions.includes('platform.manage')).toBe(role === 'it_admin');
      },
    );

    it('keeps learner and manager access when an admin assignment needs OTP', async () => {
      vi.stubEnv('REQUIRE_ADMIN_MFA', 'true');
      const { subject } = fresh();
      const id = await seedPerson(t.db, org, { externalId: subject, status: 'active' });
      const claims = { subject, emailVerified: false, otpVerified: false };
      expect(await loadPrincipal(t.db, claims)).toMatchObject({ id, roles: [], permissions: [] });
      await give(id, 'manager');
      const manager = await loadPrincipal(t.db, claims);
      expect(manager.permissions).toEqual(['people.read', 'progress.read']);
      expect(manager).not.toHaveProperty('adminNeedsCode');
      await give(id, 'admin');
      expect(await loadPrincipal(t.db, claims)).toEqual({ ...manager, adminNeedsCode: 'local' });
    });

    it('holds the auditor role back until a one-time code', async () => {
      vi.stubEnv('REQUIRE_ADMIN_MFA', 'true');
      const { subject } = fresh();
      const id = await seedPerson(t.db, org, { externalId: subject, status: 'active' });
      await give(id, 'auditor');
      const claims = { subject, emailVerified: false };
      const weak = await loadPrincipal(t.db, claims);
      expect(weak).toMatchObject({ roles: [], permissions: [], adminNeedsCode: 'local' });
      const strong = await loadPrincipal(t.db, { ...claims, otpVerified: true });
      expect(strong.permissions).toEqual(['people.read', 'progress.read', 'audit.read']);
      expect(strong).not.toHaveProperty('adminNeedsCode');
    });

    it.each([
      [undefined, undefined, false],
      ['production', undefined, false],
      ['production', '', false],
      ['production', 'false', true],
      ['production', 'true', false],
      // A typing mistake never takes the code away.
      ['production', 'yes', false],
      ['development', undefined, true],
      ['development', 'true', false],
    ])(
      'NODE_ENV=%s and REQUIRE_ADMIN_MFA=%s govern password-only admin access',
      async (mode, flag, granted) => {
        vi.stubEnv('NODE_ENV', mode);
        vi.stubEnv('REQUIRE_ADMIN_MFA', flag);
        const { subject } = fresh();
        const id = await seedPerson(t.db, org, { externalId: subject, status: 'active' });
        await give(id, 'admin');
        const principal = await loadPrincipal(t.db, { subject, emailVerified: false });
        expect(principal.permissions.includes('people.manage')).toBe(granted);
        expect(principal.adminNeedsCode).toBe(granted ? undefined : 'local');
      },
    );
  });

  it('returns the person who already signed in before, with what their roles allow', async () => {
    const { subject, email } = fresh();
    const id = await seedPerson(t.db, org, { externalId: subject, email, status: 'active' });
    await give(id, 'manager');

    const principal = await loadPrincipal(t.db, { subject, emailVerified: false });

    expect(principal).toEqual({
      id,
      organisationId: org,
      email,
      displayName: null,
      roles: ['manager'],
      permissions: ['people.read', 'progress.read'],
    });
  });

  it('lets a person with no role in, with no permissions', async () => {
    const { subject, email } = fresh();
    await seedPerson(t.db, org, { externalId: subject, email, status: 'active' });
    expect(await loadPrincipal(t.db, { subject, emailVerified: false })).toMatchObject({
      roles: [],
      permissions: [],
    });
  });

  it('gives nothing for a role name it does not know, or a role over one unit', async () => {
    const { subject, email } = fresh();
    const id = await seedPerson(t.db, org, { externalId: subject, email, status: 'active' });
    await give(id, 'superuser');
    await give(id, 'admin', await seedUnit(t.db, org));

    const principal = await loadPrincipal(t.db, { subject, emailVerified: true });

    expect(principal).toMatchObject({ roles: ['superuser'], permissions: [] });
  });

  it('links a first sign-in to the person added with that email, and makes them active', async () => {
    const { subject, email } = fresh();
    const id = await seedPerson(t.db, org, { email });
    await give(id, 'author');

    const principal = await loadPrincipal(t.db, { subject, email, emailVerified: true });

    expect(principal).toMatchObject({ id, permissions: ['courses.manage'] });
    expect(await statusOf(id)).toEqual({ status: 'active', externalId: subject });
  });

  it('answers the first sign-in with the name the token gave', async () => {
    const { subject, email } = fresh();
    await seedPerson(t.db, org, { email });
    const claims = { subject, email, emailVerified: true };
    const first = await loadPrincipal(t.db, { ...claims, name: 'Ada Example' });
    expect(first.displayName).toBe('Ada Example');
    const later = await loadPrincipal(t.db, { ...claims, name: 'Ada Renamed' });
    expect(later.displayName).toBe('Ada Example');
  });

  it('never links on an email the identity provider has not verified', async () => {
    const { subject, email } = fresh();
    const id = await seedPerson(t.db, org, { email });

    expect(await codeOf(loadPrincipal(t.db, { subject, email, emailVerified: false }))).toBe(
      'email_not_verified',
    );
    expect(await statusOf(id)).toEqual({ status: 'invited', externalId: null });
  });

  it('turns away a sign-in with no email and no account', async () => {
    const { subject } = fresh();
    expect(await codeOf(loadPrincipal(t.db, { subject, emailVerified: true }))).toBe(
      'not_registered',
    );
  });

  it('turns away a verified email nobody added', async () => {
    const { subject, email } = fresh();
    expect(await codeOf(loadPrincipal(t.db, { subject, email, emailVerified: true }))).toBe(
      'not_registered',
    );
  });

  it('turns away a deactivated person who signed in before', async () => {
    const { subject, email } = fresh();
    await seedPerson(t.db, org, {
      externalId: subject,
      email,
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    expect(await codeOf(loadPrincipal(t.db, { subject, email, emailVerified: true }))).toBe(
      'deactivated',
    );
  });

  it('does not link a deactivated person who never signed in', async () => {
    const { subject, email } = fresh();
    const id = await seedPerson(t.db, org, {
      email,
      status: 'deactivated',
      deactivatedAt: new Date(),
    });

    expect(await codeOf(loadPrincipal(t.db, { subject, email, emailVerified: true }))).toBe(
      'not_registered',
    );
    expect(await statusOf(id)).toEqual({ status: 'deactivated', externalId: null });
  });

  it('makes a person a sync added with their sign-in id active on their first visit', async () => {
    const { subject, email } = fresh();
    const id = await seedPerson(t.db, org, { externalId: subject, email });

    await loadPrincipal(t.db, { subject, emailVerified: false });

    expect(await statusOf(id)).toEqual({ status: 'active', externalId: subject });
  });

  it('lets both in when the first two requests of a new person arrive together', async () => {
    const { subject, email } = fresh();
    const id = await seedPerson(t.db, org, { email });
    const claims = { subject, email, emailVerified: true };

    const both = await Promise.all([loadPrincipal(t.db, claims), loadPrincipal(t.db, claims)]);

    expect(both.map((p) => p.id)).toEqual([id, id]);
  });

  it('does not let a second sign-in take over a person who is already linked', async () => {
    const { subject, email } = fresh();
    const id = await seedPerson(t.db, org, { email });
    await loadPrincipal(t.db, { subject, email, emailVerified: true });

    const intruder = loadPrincipal(t.db, { subject: 'someone-else', email, emailVerified: true });

    expect(await codeOf(intruder)).toBe('not_registered');
    expect(await statusOf(id)).toEqual({ status: 'active', externalId: subject });
  });

  it.each([
    ['the token has no email', { emailVerified: true }, 'the token has no email'],
    [
      'the email is not verified',
      { email: 'x@example.test', emailVerified: false },
      'not verified',
    ],
    ['nobody has the email', { email: 'x@example.test', emailVerified: true }, 'no single person'],
  ])('says in the log, by subject and never by email, that %s', async (_case, claims, reason) => {
    const failure = await loadPrincipal(t.db, { subject: 'subject-x', ...claims }).catch(
      (err: ApiError) => err,
    );

    const logged = String((failure as ApiError).cause);
    expect(logged).toContain('subject-x');
    expect(logged).toContain(reason);
    expect(logged).not.toContain('x@example.test');
    expect((failure as ApiError).message).not.toContain('subject-x');
  });
});
