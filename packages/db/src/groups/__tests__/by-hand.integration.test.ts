import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { seedRule, standing } from '../../__tests__/enrolment-rules.js';
import { seedGroup, seedMember } from '../../__tests__/groups.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { type AuditActor } from '../../audit.js';
import { auditEvents, groupMembers, groups } from '../../schema.js';
import {
  addMembersByHand,
  createGroupByHand,
  deleteGroupByHand,
  removeMembersByHand,
  updateGroupByHand,
} from '../index.js';

let t: OpenTestDb;
let org: string;
let actor: AuditActor;

beforeAll(async () => {
  t = await openTestDb();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  org = await seedOrganisation(t.db);
  actor = { id: await seedPerson(t.db, org), organisationId: org, requestId: 'req-1' };
});

const person = () => seedPerson(t.db, org, { status: 'active', displayName: 'Ada Lovelace' });
const records = () =>
  t.db
    .select({
      action: auditEvents.action,
      by: auditEvents.actorId,
      type: auditEvents.targetType,
      about: auditEvents.targetId,
      details: auditEvents.details,
      requestId: auditEvents.requestId,
    })
    .from(auditEvents)
    .where(eq(auditEvents.organisationId, org))
    .orderBy(asc(auditEvents.createdAt), asc(auditEvents.action));
const said = async () => (await records()).map(({ action, details }) => [action, details]);
const memberRows = (id: string) =>
  t.db.select().from(groupMembers).where(eq(groupMembers.groupId, id));
const by = () => ({ by: actor.id, requestId: 'req-1' });

describe('a group changed by hand', () => {
  it('has a record of who made it, and none when the name was taken', async () => {
    const made = await createGroupByHand(t.db, actor, { name: 'Wardens', description: 'Floor 2' });
    expect(await createGroupByHand(t.db, actor, { name: 'wardens' })).toMatchObject({ ok: false });
    const about = made.ok && made.group.id;
    expect(await records()).toEqual([
      { action: 'group.created', type: 'group', about, details: {}, ...by() },
    ]);
  });

  it('has a record of what changed, never the old or new text', async () => {
    const id = await seedGroup(t.db, org, { name: 'Wardens' });
    await updateGroupByHand(t.db, actor, id, { name: 'Fire wardens' });
    await updateGroupByHand(t.db, actor, id, { name: 'Marshals', description: 'Floor 2' });
    expect(await said()).toEqual([
      ['group.updated', { changed: ['name'] }],
      ['group.updated', { changed: ['name', 'description'] }],
    ]);
  });

  it('has no record when nothing really changed, or the change was refused', async () => {
    const id = await seedGroup(t.db, org, { name: 'Wardens' });
    await seedGroup(t.db, org, { name: 'Taken' });
    const synced = await seedGroup(t.db, org, { name: 'Directory', source: 'scim' });
    const theirs = await seedGroup(t.db, await seedOrganisation(t.db));
    expect(await updateGroupByHand(t.db, actor, id, {})).toMatchObject({ ok: true });
    expect(await updateGroupByHand(t.db, actor, id, { name: 'Wardens' })).toMatchObject({
      ok: true,
    });
    for (const [group, refused] of [
      [id, 'name_taken'],
      [synced, 'not_manual'],
      [theirs, 'not_found'],
    ]) {
      expect(await updateGroupByHand(t.db, actor, group, { name: 'taken' })).toEqual({
        ok: false,
        refused,
      });
    }
    expect(await records()).toEqual([]);
  });

  it('leaves its name and how many were in it when it is deleted', async () => {
    const id = await seedGroup(t.db, org, { name: 'Wardens' });
    await addMembersByHand(t.db, actor, id, [await person(), await person()]);
    expect(await deleteGroupByHand(t.db, actor, id)).toBe('deleted');
    const deletion = (await records()).filter(({ action }) => action === 'group.deleted');
    const details = { name: 'Wardens', members: '2' };
    expect(deletion).toEqual([
      { action: 'group.deleted', type: 'group', about: id, details, ...by() },
    ]);
  });

  it('has no record when it could not be deleted', async () => {
    const inUse = await seedGroup(t.db, org);
    await seedRule(t.db, org, await seedCourse(t.db, org), { kind: 'group', groupId: inUse });
    const synced = await seedGroup(t.db, org, { source: 'scim' });
    expect(await deleteGroupByHand(t.db, actor, inUse)).toBe('in_use');
    expect(await deleteGroupByHand(t.db, actor, synced)).toBe('not_manual');
    expect(await deleteGroupByHand(t.db, actor, crypto.randomUUID())).toBe('not_found');
    expect(await records()).toEqual([]);
  });
});

describe('people added to a group and removed from it by hand', () => {
  it('have one record about the group and one about each of them', async () => {
    const id = await seedGroup(t.db, org);
    const [ada, bo] = [await person(), await person()];
    await addMembersByHand(t.db, actor, id, [ada]);
    await addMembersByHand(t.db, actor, id, [ada, bo]);
    await removeMembersByHand(t.db, actor, id, [ada]);
    await removeMembersByHand(t.db, actor, id, [ada]);

    const one = { type: 'group', about: id, details: { people: '1' }, ...by() };
    const each = { type: 'person', details: { groupId: id }, ...by() };
    expect(await records()).toEqual([
      { action: 'group.members_added', ...one },
      { action: 'group.person_added', about: ada, ...each },
      { action: 'group.members_added', ...one },
      { action: 'group.person_added', about: bo, ...each },
      { action: 'group.members_removed', ...one },
      { action: 'group.person_removed', about: ada, ...each },
    ]);
    expect(JSON.stringify(await records())).not.toContain('Ada');
  });

  it('are on record as removed by hand while the directory still keeps them', async () => {
    const id = await seedGroup(t.db, org);
    const ada = await person();
    await seedMember(t.db, { organisationId: org, groupId: id, userId: ada }, { source: 'scim' });
    await addMembersByHand(t.db, actor, id, [ada]);
    expect(await removeMembersByHand(t.db, actor, id, [ada])).toMatchObject({
      stillMembers: [{ personId: ada, sources: ['scim'] }],
    });
    expect(await removeMembersByHand(t.db, actor, id, [ada])).toMatchObject({ removed: [] });
    expect((await said()).map(([action]) => action)).toEqual([
      'group.members_added',
      'group.person_added',
      'group.members_removed',
      'group.person_removed',
    ]);
  });

  it('have no record in a group of another organization', async () => {
    const theirs = await seedGroup(t.db, await seedOrganisation(t.db));
    const ada = await person();
    expect(await addMembersByHand(t.db, actor, theirs, [ada])).toBeUndefined();
    expect(await removeMembersByHand(t.db, actor, theirs, [ada])).toBeUndefined();
    expect(await records()).toEqual([]);
  });

  it('are enrolled by a rule for the group, which is not recorded as done by hand', async () => {
    const id = await seedGroup(t.db, org);
    const course = await seedCourse(t.db, org);
    await seedRule(t.db, org, course, { kind: 'group', groupId: id });
    const ada = await person();
    await addMembersByHand(t.db, actor, id, [ada]);
    expect(await standing(t.db, course)).toEqual([ada]);
    expect((await said()).map(([action]) => action)).toEqual([
      'group.members_added',
      'group.person_added',
    ]);
  });
});

it('undoes the change when its record cannot be written', async () => {
  const broken = { ...actor, id: 'not-an-id' };
  const id = await seedGroup(t.db, org, { name: 'Wardens' });
  const [ada, bo] = [await person(), await person()];
  await addMembersByHand(t.db, actor, id, [ada]);
  const before = await t.db.$count(auditEvents);

  await expect(createGroupByHand(t.db, broken, { name: 'New' })).rejects.toThrow();
  await expect(updateGroupByHand(t.db, broken, id, { name: 'New' })).rejects.toThrow();
  await expect(addMembersByHand(t.db, broken, id, [bo])).rejects.toThrow();
  await expect(removeMembersByHand(t.db, broken, id, [ada])).rejects.toThrow();
  await expect(deleteGroupByHand(t.db, broken, id)).rejects.toThrow();

  const left = await t.db.select().from(groups).where(eq(groups.organisationId, org));
  expect(left.map(({ name }) => name)).toEqual(['Wardens']);
  expect((await memberRows(id)).map(({ userId }) => userId)).toEqual([ada]);
  expect(await t.db.$count(auditEvents)).toBe(before);
});

it('keeps a record for each of 500 people added at once', async () => {
  const id = await seedGroup(t.db, org);
  const people: string[] = [];
  for (let i = 0; i < 500; i += 1) {
    people.push(await person());
  }
  await addMembersByHand(t.db, actor, id, people);
  const about = (await records()).filter(({ action }) => action === 'group.person_added');
  expect(new Set(about.map((record) => record.about))).toEqual(new Set(people));
  expect((await said())[0]).toEqual(['group.members_added', { people: '500' }]);
});
