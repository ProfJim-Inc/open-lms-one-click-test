import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedGroup, seedMember } from '../../__tests__/groups.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { type ScimActor } from '../../audit.js';
import { auditEvents, groupMembers, groups } from '../../schema.js';
import {
  addGroupMembers,
  changeScimGroup,
  createScimGroup,
  deleteScimGroup,
  findGroup,
  findScimGroup,
  removeGroupMembers,
  updateGroup,
} from '../index.js';

let t: OpenTestDb;
let actor: ScimActor;
let org: string;
let ada: string;
let bob: string;
let outsider: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  actor = {
    type: 'scim_token',
    id: crypto.randomUUID(),
    organisationId: org,
    requestId: 'sync-group',
  };
  ada = await seedPerson(t.db, org);
  bob = await seedPerson(t.db, org);
  outsider = await seedPerson(t.db, await seedOrganisation(t.db));
});

afterAll(async () => {
  await t.close();
});

const events = (id: string) => t.db.select().from(auditEvents).where(eq(auditEvents.targetId, id));

const holds = (id: string) => t.db.select().from(groupMembers).where(eq(groupMembers.groupId, id));

describe('SCIM group writes', () => {
  it('keeps each membership source independent while reporting each person once', async () => {
    const { id } = await createScimGroup(t.db, actor, {
      name: 'Support',
      sourceId: 'external-1',
      memberIds: [ada, ada, bob],
    });
    expect(await findGroup(t.db, org, id)).toMatchObject({ source: 'scim', memberCount: 2 });
    expect(await updateGroup(t.db, org, id, { name: 'Changed' })).toMatchObject({
      refused: 'not_manual',
    });
    await addGroupMembers(t.db, org, id, [ada]);
    await seedMember(
      t.db,
      { organisationId: org, groupId: id, userId: ada },
      { source: 'rule', sourceId: 'r1' },
    );
    expect((await findScimGroup(t.db, org, id))?.memberIds).toEqual([ada, bob].sort());
    await removeGroupMembers(t.db, org, id, [bob]);
    expect((await holds(id)).filter((row) => row.userId === bob)).toMatchObject([
      { source: 'scim' },
    ]);
    const group = await changeScimGroup(t.db, actor, id, { members: [{ op: 'replace', ids: [] }] });
    expect(group.memberIds).toEqual([ada]);
    expect((await holds(id)).map((row) => row.source).sort()).toEqual(['manual', 'rule']);
    const audit = await events(id);
    expect(audit.map((row) => row.action).sort()).toEqual([
      'group.created',
      'group.members_added',
      'group.members_removed',
    ]);
    for (const event of audit) {
      expect(event).toMatchObject({
        organisationId: org,
        actorType: 'scim_token',
        actorId: actor.id,
        requestId: 'sync-group',
        targetType: 'group',
      });
    }
    expect(Object.fromEntries(audit.map((row) => [row.action, row.details]))).toEqual({
      'group.created': {},
      'group.members_added': { people: '2' },
      // Ada stays in the group by hand and by rule, but the directory took out both.
      'group.members_removed': { people: '2' },
    });
    await deleteScimGroup(t.db, actor, id);
    expect(await holds(id)).toEqual([]);
    const [deletion] = (await events(id)).filter((row) => row.action === 'group.deleted');
    expect(deletion.details).toEqual({ name: 'Support', members: '1' });
  });

  it('replays a sequence without rewriting rows, touching timestamps or auditing twice', async () => {
    const { id } = await createScimGroup(t.db, actor, { name: 'Sales', memberIds: [ada] });
    const change = () =>
      changeScimGroup(t.db, actor, id, {
        name: 'Sales team',
        sourceId: 'sales',
        members: [
          { op: 'remove', ids: [ada] },
          { op: 'add', ids: [bob, ada] },
        ],
      });
    const first = await change();
    const members = await holds(id);
    expect(first).toMatchObject({
      name: 'Sales team',
      sourceId: 'sales',
      memberIds: [ada, bob].sort(),
    });
    expect(await change()).toEqual(first);
    expect(await holds(id)).toEqual(members);
    expect((await events(id)).map((row) => row.action).sort()).toEqual([
      'group.created',
      'group.members_added',
      'group.members_added',
      'group.updated',
    ]);
  });

  it('rolls back membership, metadata and audit events if one person cannot be added', async () => {
    const id = await seedGroup(t.db, org, { source: 'scim', name: 'Engineering' });
    const inactive = await seedPerson(t.db, org, {
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    for (const personId of [inactive, outsider, crypto.randomUUID()]) {
      await expect(
        changeScimGroup(t.db, actor, id, {
          name: 'New name',
          members: [{ op: 'add', ids: [ada, personId] }],
        }),
      ).rejects.toMatchObject({ reason: 'invalid_member' });
      expect(await findGroup(t.db, org, id)).toMatchObject({ name: 'Engineering', memberCount: 0 });
      expect(await events(id)).toEqual([]);
    }
    await expect(
      createScimGroup(t.db, actor, { name: 'Fail', memberIds: [ada, outsider] }),
    ).rejects.toMatchObject({ reason: 'invalid_member' });
    expect(await t.db.select().from(groups).where(eq(groups.name, 'Fail'))).toEqual([]);
  });

  it('validates an addition even when a later operation removes the same id', async () => {
    const id = await seedGroup(t.db, org, { source: 'scim', name: 'Unchanged' });
    await expect(
      changeScimGroup(t.db, actor, id, {
        name: 'Should roll back',
        members: [
          { op: 'add', ids: [outsider] },
          { op: 'remove', ids: [outsider] },
        ],
      }),
    ).rejects.toMatchObject({ reason: 'invalid_member' });
    expect((await findGroup(t.db, org, id))?.name).toBe('Unchanged');
    expect(await events(id)).toEqual([]);
  });

  it('commits no membership, timestamp or audit change for a valid cancelled addition', async () => {
    const id = await seedGroup(t.db, org, { source: 'scim' });
    const before = await findScimGroup(t.db, org, id);
    const after = await changeScimGroup(t.db, actor, id, {
      members: [
        { op: 'add', ids: [ada] },
        { op: 'replace', ids: [] },
      ],
    });
    expect(after).toEqual(before);
    expect(await holds(id)).toEqual([]);
    expect(await events(id)).toEqual([]);
  });

  it('excludes SCIM-deleted users from the response while preserving local rows', async () => {
    const id = await seedGroup(t.db, org);
    const userId = await seedPerson(t.db, org, {
      scimDeletedAt: new Date(),
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    await seedMember(t.db, { organisationId: org, groupId: id, userId });
    expect((await findScimGroup(t.db, org, id))?.memberIds).toEqual([]);
    expect(await holds(id)).toMatchObject([{ userId, source: 'manual' }]);
  });

  it('rolls back an entire change if the audit record is refused', async () => {
    const id = await seedGroup(t.db, org, { source: 'scim', name: 'Atomic' });
    await t.db.execute(
      sql`alter table audit_events add constraint fail_sync_audit check (action <> 'group.members_added') not valid`,
    );
    try {
      await expect(
        changeScimGroup(t.db, actor, id, {
          name: 'Not saved',
          members: [{ op: 'add', ids: [bob] }],
        }),
      ).rejects.toThrow();
      expect(await findGroup(t.db, org, id)).toMatchObject({ name: 'Atomic', memberCount: 0 });
      expect(await events(id)).toEqual([]);
    } finally {
      await t.db.execute(sql`alter table audit_events drop constraint fail_sync_audit`);
    }
  });
});
