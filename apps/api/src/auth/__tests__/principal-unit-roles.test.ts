import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { schema } from '@open-lms/db';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { type ApiError } from '../../errors.js';
import { loadPrincipal } from '../principal.js';

let t: OpenTestDb;
let org: string;
let n = 0;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const give = (userId: string, role: string, orgUnitId?: string) =>
  t.db.insert(schema.roleAssignments).values({ organisationId: org, userId, role, orgUnitId });

async function signedInPerson(overrides: Parameters<typeof seedPerson>[2] = {}) {
  n += 1;
  const subject = `unit-role-subject-${n}`;
  const id = await seedPerson(t.db, org, { externalId: subject, status: 'active', ...overrides });
  return { id, load: () => loadPrincipal(t.db, { subject, emailVerified: false }) };
}

describe('loadPrincipal, for roles held over a unit', () => {
  it('carries the role with its unit and what it gives there', async () => {
    const person = await signedInPerson();
    const unit = await seedUnit(t.db, org);
    await give(person.id, 'manager', unit);

    const principal = await person.load();

    expect(principal.unitRoles).toEqual([
      { orgUnitId: unit, role: 'manager', permissions: ['people.read', 'progress.read'] },
    ]);
  });

  it('gives nothing across the organisation for it', async () => {
    const person = await signedInPerson();
    await give(person.id, 'manager', await seedUnit(t.db, org));

    const principal = await person.load();

    expect(principal).toMatchObject({ roles: [], permissions: [] });
  });

  it.each(['admin', 'author', 'superuser'])(
    'leaves out %s over a unit, which gives nothing there',
    async (role) => {
      const person = await signedInPerson();
      await give(person.id, role, await seedUnit(t.db, org));

      expect(await person.load()).not.toHaveProperty('unitRoles');
    },
  );

  it('keeps organisation-wide roles and unit roles apart on one person', async () => {
    const person = await signedInPerson();
    const unit = await seedUnit(t.db, org);
    await give(person.id, 'author');
    await give(person.id, 'manager', unit);

    const principal = await person.load();

    expect(principal.permissions).toEqual(['courses.manage']);
    expect(principal.unitRoles?.map((held) => held.orgUnitId)).toEqual([unit]);
  });

  it('has no such field for a person who holds none', async () => {
    const person = await signedInPerson();
    await give(person.id, 'manager');

    expect(await person.load()).not.toHaveProperty('unitRoles');
  });

  it('turns a deactivated person away, whatever they hold over a unit', async () => {
    const person = await signedInPerson({ status: 'deactivated', deactivatedAt: new Date() });
    await give(person.id, 'manager', await seedUnit(t.db, org));

    const failure = await person.load().catch((err: unknown) => err);

    expect((failure as ApiError).code).toBe('deactivated');
  });

  it('keeps a role over a unit on a password-only admin session, which loses only admin', async () => {
    vi.stubEnv('REQUIRE_ADMIN_MFA', 'true');
    const person = await signedInPerson();
    const unit = await seedUnit(t.db, org);
    await give(person.id, 'admin');
    await give(person.id, 'manager', unit);

    const principal = await person.load();

    expect(principal).toMatchObject({ roles: [], permissions: [] });
    expect(principal.unitRoles).toEqual([
      { orgUnitId: unit, role: 'manager', permissions: ['people.read', 'progress.read'] },
    ]);
  });
});
