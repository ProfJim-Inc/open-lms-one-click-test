import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pageOf } from './audit-log.js';
import { auditAbout, giveRoleRow, policy, roleRows, seedActor } from './people.js';
import { openTestDb, seedOrganisation, seedPerson, seedUnit, type OpenTestDb } from './test-db.js';
import {
  createGroupRoleMapping,
  deleteGroupRoleMapping,
  findGroupRoleMapping,
  listGroupRoleMappings,
  updateGroupRoleMapping,
} from '../group-role-mappings.js';
import { type PeopleActor } from '../people/types.js';
import { auditEvents, roleAssignments } from '../schema.js';

const access = { ...policy('roles'), mayScope: (role: string) => role === 'manager' };
const managers = { groupPath: '/Operations', role: 'manager' };
let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

async function admin() {
  return seedActor(t.db, await seedOrganisation(t.db), 'admin');
}

async function create(
  actor: PeopleActor,
  input: Parameters<typeof createGroupRoleMapping>[3] = managers,
) {
  const result = await createGroupRoleMapping(t.db, actor, access, input);
  if ('refused' in result) {
    throw new Error(`refused: ${result.refused}`);
  }
  return result;
}

describe('sign-in group mappings', () => {
  it('audits the exact school group key when changing a grant to a local path', async () => {
    const actor = await admin();
    const groupPath = 'saml:north-1:/Admins';
    const { id } = await create(actor, { ...managers, groupPath });
    await updateGroupRoleMapping(t.db, actor, access, id, { groupPath: '/Admins' });
    expect(await auditAbout(t.db, id)).toContainEqual(
      expect.objectContaining({
        details: expect.objectContaining({ previousGroupPath: groupPath, groupPath: '/Admins' }),
      }),
    );
  });

  it('orders grants by path, role and scope, visible only in their organisation', async () => {
    const actor = await admin();
    const other = await admin();
    const orgUnitId = await seedUnit(t.db, actor.organisationId);
    const wide = await create(actor);
    const scoped = await create(actor, { ...managers, orgUnitId });
    const author = await create(actor, { ...managers, role: 'author' });
    const first = await create(actor, { ...managers, groupPath: '/Finance' });
    await create(other);

    expect(await listGroupRoleMappings(t.db, actor.organisationId)).toEqual([
      first,
      author,
      scoped,
      wide,
    ]);
    expect(await findGroupRoleMapping(t.db, other.organisationId, wide.id)).toBeUndefined();
    expect(await updateGroupRoleMapping(t.db, other, access, wide.id, { role: 'author' })).toEqual({
      refused: 'not_found',
    });
    expect(await deleteGroupRoleMapping(t.db, other, access, wide.id)).toEqual({
      refused: 'not_found',
    });
    expect(await findGroupRoleMapping(t.db, actor.organisationId, wide.id)).toEqual(wide);
  });

  it('rechecks the actor after their authority was withdrawn', async () => {
    const actor = await admin();
    const { id } = await create(actor);
    await t.db.delete(roleAssignments).where(eq(roleAssignments.userId, actor.id));

    const denied = { refused: 'not_allowed' };
    expect(await createGroupRoleMapping(t.db, actor, access, managers)).toEqual(denied);
    expect(await updateGroupRoleMapping(t.db, actor, access, id, { role: 'author' })).toEqual(
      denied,
    );
    expect(await deleteGroupRoleMapping(t.db, actor, access, id)).toEqual(denied);
    expect(await auditAbout(t.db, id)).toHaveLength(1);
  });

  it('requires permission to assign both the old role and the new role', async () => {
    const actor = await admin();
    const it = await seedActor(t.db, actor.organisationId, 'it_admin');
    const protectedGrant = { ...managers, role: 'it_admin' };
    const high = await create(it, protectedGrant);
    const low = await create(actor);
    const denied = { refused: 'not_allowed' };

    expect(await createGroupRoleMapping(t.db, actor, access, protectedGrant)).toEqual(denied);
    expect(await updateGroupRoleMapping(t.db, actor, access, low.id, protectedGrant)).toEqual(
      denied,
    );
    expect(await updateGroupRoleMapping(t.db, actor, access, high.id, managers)).toEqual(denied);
    expect(await deleteGroupRoleMapping(t.db, actor, access, high.id)).toEqual(denied);
    expect(await auditAbout(t.db, high.id)).toHaveLength(1);
  });

  it('checks the resulting scope after a partial edit and accepts an explicit return to organisation-wide', async () => {
    const actor = await admin();
    const orgUnitId = await seedUnit(t.db, actor.organisationId);
    const { id } = await create(actor, { ...managers, orgUnitId });
    const author = { role: 'author' };
    expect(
      await createGroupRoleMapping(t.db, actor, access, { ...managers, ...author, orgUnitId }),
    ).toEqual({ refused: 'invalid_scope' });
    expect(await updateGroupRoleMapping(t.db, actor, access, id, author)).toEqual({
      refused: 'invalid_scope',
    });
    const wide = { ...author, orgUnitId: null };
    expect(await updateGroupRoleMapping(t.db, actor, access, id, wide)).toMatchObject(wide);
    expect(await updateGroupRoleMapping(t.db, actor, access, id, { orgUnitId })).toEqual({
      refused: 'invalid_scope',
    });

    const events = await t.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.targetId, id))
      .orderBy(auditEvents.createdAt);
    expect(
      events.map(({ action, targetType, details }) => ({ action, targetType, details })),
    ).toEqual([
      {
        action: 'group_role_mapping.created',
        targetType: 'group_role_mapping',
        details: { ...managers, orgUnitId },
      },
      {
        action: 'group_role_mapping.updated',
        targetType: 'group_role_mapping',
        details: {
          groupPath: managers.groupPath,
          role: 'author',
          orgUnitId: 'organisation',
          previousGroupPath: managers.groupPath,
          previousRole: 'manager',
          previousOrgUnitId: orgUnitId,
        },
      },
    ]);
  });

  it('rejects duplicate grants and units from another organisation without changing the mapping', async () => {
    const actor = await admin();
    const elsewhere = await seedUnit(t.db, await seedOrganisation(t.db));
    const original = await create(actor);
    await create(actor, { ...managers, groupPath: '/Other' });

    for (const [changes, refused] of [
      [{ groupPath: '/Other' }, 'duplicate'],
      [{ orgUnitId: elsewhere }, 'unit_not_found'],
    ] as const) {
      expect(
        await createGroupRoleMapping(t.db, actor, access, { ...managers, ...changes }),
      ).toEqual({ refused });
      expect(await updateGroupRoleMapping(t.db, actor, access, original.id, changes)).toEqual({
        refused,
      });
    }
    expect(await findGroupRoleMapping(t.db, actor.organisationId, original.id)).toEqual(original);
    expect(await auditAbout(t.db, original.id)).toHaveLength(1);
  });

  it.each(['update', 'delete'])(
    '%s clears only this mapping’s grants for every affected person',
    async (action) => {
      const actor = await admin();
      const org = actor.organisationId;
      const orgUnitId = await seedUnit(t.db, org);
      const mapping = await create(actor, { ...managers, orgUnitId });
      const source = `idp-group:${mapping.id}`;
      const first = await seedPerson(t.db, org);
      const second = await seedPerson(t.db, org);
      for (const person of [first, second]) {
        await giveRoleRow(t.db, org, person, 'manager', { orgUnitId, source });
      }
      await giveRoleRow(t.db, org, first, 'manager', { orgUnitId });
      const otherSource = `idp-group:${crypto.randomUUID()}`;
      await giveRoleRow(t.db, org, first, 'manager', { orgUnitId, source: otherSource });
      const otherOrg = await seedOrganisation(t.db);
      const other = await seedPerson(t.db, otherOrg);
      await giveRoleRow(t.db, otherOrg, other, 'manager', { source });

      const id = mapping.id.toUpperCase();
      expect(
        await updateGroupRoleMapping(t.db, actor, access, id, {
          orgUnitId: orgUnitId.toUpperCase(),
        }),
      ).toEqual(mapping);
      expect(await auditAbout(t.db, id)).toHaveLength(1);
      expect(await roleRows(t.db, second)).toEqual([{ role: 'manager', source }]);

      if (action === 'update') {
        expect(
          await updateGroupRoleMapping(t.db, actor, access, id, { groupPath: '/Other' }),
        ).toEqual({ ...mapping, groupPath: '/Other' });
      } else {
        expect(await deleteGroupRoleMapping(t.db, actor, access, id)).toEqual(mapping);
        expect(await findGroupRoleMapping(t.db, org, id)).toBeUndefined();
        const subject = { type: 'group_role_mapping', id: mapping.id };
        const { events } = await pageOf(t.db, org, { subject });
        expect(events).toHaveLength(2);
        for (const event of events) {
          expect(event.subject).toEqual({ ...subject, name: null, status: 'deleted' });
          expect(event.details).toEqual({ ...managers, orgUnitId });
        }
      }
      expect((await roleRows(t.db, first)).map((row) => row.source).sort()).toEqual([
        otherSource,
        'manual',
      ]);
      expect(await roleRows(t.db, second)).toEqual([]);
      expect(await roleRows(t.db, other)).toEqual([{ role: 'manager', source }]);
      for (const person of [first, second]) {
        expect(await auditAbout(t.db, person)).toEqual([
          {
            action: 'unit.role_removed',
            actorType: 'person',
            actorId: actor.id,
            organisationId: org,
            requestId: actor.requestId,
            details: { role: 'manager', unitId: orgUnitId, mappingId: mapping.id },
          },
        ]);
      }
      expect(await auditAbout(t.db, other)).toEqual([]);
      expect(await auditAbout(t.db, id)).toContainEqual({
        action: `group_role_mapping.${action}d`,
        actorType: 'person',
        actorId: actor.id,
        organisationId: org,
        requestId: actor.requestId,
        details:
          action === 'delete'
            ? { ...managers, orgUnitId }
            : {
                ...managers,
                groupPath: '/Other',
                orgUnitId,
                previousGroupPath: managers.groupPath,
                previousRole: 'manager',
                previousOrgUnitId: orgUnitId,
              },
      });
    },
  );
});
