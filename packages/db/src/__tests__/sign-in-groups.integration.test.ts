import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { pageOf } from './audit-log.js';
import { giveRoleRow, policy, roleRows, seedActor, seedSignedIn } from './people.js';
import { openTestDb, seedOrganisation, seedUnit, type OpenTestDb } from './test-db.js';
import { bootstrapFirstAdmin } from '../first-admin.js';
import { removeRole } from '../people/roles.js';
import { groupRoleMappings } from '../schema.js';
import { findPersonBySubject, findPersonForSignIn } from '../sign-in.js';

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});
afterAll(() => t.close());

async function setup() {
  const organisationId = await seedOrganisation(t.db);
  const subject = crypto.randomUUID();
  const id = await seedSignedIn(t.db, organisationId, { externalId: subject });
  const map = async (groupPath: string, role: string, orgUnitId?: string) => {
    const [row] = await t.db
      .insert(groupRoleMappings)
      .values({ organisationId, groupPath, role, orgUnitId })
      .returning();
    return row.id;
  };
  const visit = (...groups: string[]) => findPersonForSignIn(t.db, subject, groups);
  return { organisationId, id, subject, map, visit };
}

describe('roles from a sign-in group', () => {
  it('allows recovery when the last direct IT admin steps down after a mapped admin left', async () => {
    const { organisationId, id: b, map, visit } = await setup();
    const a = await seedActor(t.db, organisationId, 'it_admin');
    await giveRoleRow(t.db, organisationId, a.id, 'admin');
    const mapping = await map('/IT', 'it_admin');
    expect((await visit('/IT'))?.roles).toEqual(['it_admin']);
    // B leaves the directory without another sign-in or a change to their LMS account.
    const first = { email: 'recover@example.test', role: 'it_admin', organisationName: 'Test' };
    expect(await bootstrapFirstAdmin(t.db, first)).toBe('ignored');
    expect(await removeRole(t.db, a, policy('roles'), a.id, 'it_admin')).toMatchObject({
      ok: true,
    });
    expect(await bootstrapFirstAdmin(t.db, first)).toBe('granted');
    expect(await roleRows(t.db, b)).toEqual([{ role: 'it_admin', source: `idp-group:${mapping}` }]);
    const recovered = await t.db.query.users.findFirst({
      where: (u, { eq }) => eq(u.email, first.email),
    });
    expect(await roleRows(t.db, recovered!.id)).toEqual([
      { role: 'it_admin', source: 'bootstrap' },
    ]);
  });

  it('opens no transaction for unmatched groups or unchanged grants, even over a unit', async () => {
    const { organisationId, map, visit } = await setup();
    const unit = await seedUnit(t.db, organisationId);
    const transaction = vi.spyOn(t.db, 'transaction');
    try {
      expect((await visit('/Unknown'))?.roles).toEqual([]);
      expect(transaction).not.toHaveBeenCalled();
      await map('/Leads', 'manager', unit);
      const signedIn = await visit('/Leads');
      expect(signedIn?.unitRoles).toEqual([{ role: 'manager', orgUnitId: unit }]);
      expect(transaction).toHaveBeenCalledOnce();
      expect(await visit('/Leads', '/Unknown')).toEqual(signedIn);
      expect(transaction).toHaveBeenCalledOnce();
    } finally {
      transaction.mockRestore();
    }
  });

  it('rechecks mappings and grants after another sign-in wins the lock', async () => {
    const { organisationId, map, visit } = await setup();
    const deleted = await map('/Editors', 'author');
    const other = await map('/IT', 'it_admin');
    // The in-process database has one connection. Interleave both changes just before BEGIN.
    const begin = t.db.transaction.bind(t.db);
    const transaction = vi.spyOn(t.db, 'transaction').mockImplementationOnce(async (change) => {
      await t.db.delete(groupRoleMappings).where(eq(groupRoleMappings.id, deleted));
      await visit('/IT');
      return begin(change);
    });
    try {
      expect((await visit('/Editors'))?.roles).toEqual([]);
    } finally {
      transaction.mockRestore();
    }
    const { events } = await pageOf(t.db, organisationId);
    expect(events.map(({ action, details }) => [action, details.mappingId])).toEqual([
      ['role.removed', other],
      ['role.given', other],
    ]);
  });

  it('records only actual grants and withdrawals, including loss of the last group', async () => {
    const { organisationId, id, map, visit } = await setup();
    const orgUnitId = await seedUnit(t.db, organisationId);
    const wide = {
      mappingId: await map('/Staff', 'admin'),
      role: 'admin',
    };
    const unit = {
      mappingId: await map('/Staff', 'manager', orgUnitId),
      role: 'manager',
      unitId: orgUnitId,
    };
    await giveRoleRow(t.db, organisationId, id, 'admin');
    await visit('/Staff');
    await visit('/Staff');
    const history = async () => (await pageOf(t.db, organisationId)).events;
    expect(await history()).toHaveLength(2);
    await visit();
    await visit();
    const events = await history();
    expect(events).toHaveLength(4);
    // A role over one unit has its own actions, so nobody reads it as one over everyone.
    for (const [action, details] of [
      ['role.given', wide],
      ['role.removed', wide],
      ['unit.role_given', unit],
      ['unit.role_removed', unit],
    ]) {
      expect(events).toContainEqual(
        expect.objectContaining({
          action,
          details,
          actor: null,
          requestId: null,
          subject: expect.objectContaining({ type: 'person', id, status: 'active' }),
        }),
      );
    }
    expect(await roleRows(t.db, id)).toEqual([{ role: 'admin', source: 'manual' }]);
  });

  it('reads a mapped role by subject alone, without withdrawing it or recording anything', async () => {
    const { organisationId, id, subject, map, visit } = await setup();
    const mapping = await map('/Editors', 'author');
    await visit('/Editors');

    expect((await findPersonBySubject(t.db, subject))?.roles).toEqual(['author']);

    expect(await roleRows(t.db, id)).toEqual([{ role: 'author', source: `idp-group:${mapping}` }]);
    expect((await pageOf(t.db, organisationId)).events).toHaveLength(1);
  });

  it('rolls back a grant if its audit record fails', async () => {
    const { id, map, visit } = await setup();
    await map('/Editors', 'author');
    await t.db.execute(sql`alter table audit_events add constraint fail_audit
      check (action <> 'role.given') not valid`);
    try {
      await expect(visit('/Editors')).rejects.toThrow();
      expect(await roleRows(t.db, id)).toEqual([]);
    } finally {
      await t.db.execute(sql`alter table audit_events drop constraint fail_audit`);
    }
  });
});
