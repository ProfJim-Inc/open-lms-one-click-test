import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pageOf, seedEvent, seedToken } from '../../__tests__/audit-log.js';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { seedGroup } from '../../__tests__/groups.js';
import { seedLibraryItem } from '../../__tests__/library-seeds.js';
import { seedLtiTool } from '../../__tests__/lti-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { READY, seedVideo } from '../../__tests__/video-seeds.js';
import * as schema from '../../schema.js';

let t: OpenTestDb;
beforeAll(async () => {
  t = await openTestDb();
});
afterAll(() => t.close());

async function onlyEvent(org: string) {
  const { events } = await pageOf(t.db, org);
  expect(events).toHaveLength(1);
  return events[0];
}

describe('who did it and what to, named as they are today', () => {
  it('names a person by display name, else by email, with their status', async () => {
    const org = await seedOrganisation(t.db);
    const actorId = await seedPerson(t.db, org, { displayName: 'Asha', status: 'active' });
    const targetId = await seedPerson(t.db, org, {
      email: 'rahul@example.test',
      status: 'invited',
    });
    await seedEvent(t.db, org, {
      actorId,
      targetId,
      action: 'role.given',
      details: { role: 'admin' },
    });
    const event = await onlyEvent(org);
    expect(event.actor).toEqual({ type: 'person', id: actorId, name: 'Asha', status: 'active' });
    expect(event.subject).toEqual({
      type: 'person',
      id: targetId,
      name: 'rahul@example.test',
      status: 'invited',
    });
  });

  it('still names a person who was deactivated, or removed by a directory sync', async () => {
    const org = await seedOrganisation(t.db);
    const gone = { status: 'deactivated', deactivatedAt: new Date() } as const;
    const actorId = await seedPerson(t.db, org, { displayName: 'Asha', ...gone });
    const targetId = await seedPerson(t.db, org, {
      displayName: 'Rahul',
      ...gone,
      scimDeletedAt: new Date(),
    });
    await seedEvent(t.db, org, { actorId, targetId });
    const event = await onlyEvent(org);
    expect(event.actor).toMatchObject({ name: 'Asha', status: 'deactivated' });
    expect(event.subject).toMatchObject({ name: 'Rahul', status: 'removed' });
  });

  it('answers an id with no row any more as deleted, with no name', async () => {
    const org = await seedOrganisation(t.db);
    const groupId = await seedGroup(t.db, org, { name: 'Sales' });
    const actorId = crypto.randomUUID();
    await seedEvent(t.db, org, { actorId, targetType: 'group', targetId: groupId });
    await t.db.delete(schema.groups).where(eq(schema.groups.id, groupId));
    const event = await onlyEvent(org);
    expect(event.actor).toEqual({ type: 'person', id: actorId, name: null, status: 'deleted' });
    expect(event.subject).toEqual({ type: 'group', id: groupId, name: null, status: 'deleted' });
  });

  it.each(['course', 'learning_path', 'unit', 'group'])(
    'names a deleted %s as its deletion kept it, in the older records too',
    async (targetType) => {
      const org = await seedOrganisation(t.db);
      const about = { targetType, targetId: crypto.randomUUID() };
      const details = { name: 'Field sales' };
      await seedEvent(t.db, org, { ...about, action: `${targetType}.created` });
      await seedEvent(t.db, org, { ...about, action: `${targetType}.deleted`, details });
      const { events } = await pageOf(t.db, org);
      const named = {
        type: targetType,
        id: about.targetId,
        name: 'Field sales',
        status: 'deleted',
      };
      expect(events.map(({ subject }) => subject)).toEqual([named, named]);
    },
  );

  it('has no name for a deletion from before names were kept', async () => {
    const org = await seedOrganisation(t.db);
    await seedEvent(t.db, org, { targetType: 'unit', action: 'unit.deleted' });
    const event = await onlyEvent(org);
    expect(event.subject).toMatchObject({ name: null, status: 'deleted' });
    expect(event.details).toEqual({});
  });

  it('takes no name from another organisation, and none for a person', async () => {
    const mine = await seedOrganisation(t.db);
    const theirs = await seedOrganisation(t.db);
    const unit = { targetType: 'unit', targetId: crypto.randomUUID() };
    const details = { name: 'Not yours' };
    await seedEvent(t.db, theirs, { ...unit, action: 'unit.deleted', details });
    await seedEvent(t.db, mine, { ...unit, action: 'unit.created' });
    await seedEvent(t.db, mine, { action: 'person.deleted', details });
    const { events } = await pageOf(t.db, mine);
    expect(events.map(({ subject }) => subject.name)).toEqual([null, null]);
    expect(JSON.stringify(events)).not.toContain('Not yours');
  });

  it('names a group by its name', async () => {
    const org = await seedOrganisation(t.db);
    const groupId = await seedGroup(t.db, org, { name: 'Sales' });
    await seedEvent(t.db, org, { targetType: 'group', targetId: groupId, action: 'group.created' });
    expect((await onlyEvent(org)).subject).toEqual({
      type: 'group',
      id: groupId,
      name: 'Sales',
      status: 'active',
    });
  });

  it('names a library item by its title', async () => {
    const org = await seedOrganisation(t.db);
    const id = await seedLibraryItem(t.db, org, { title: 'Welcome video' });
    const type = 'library_item';
    await seedEvent(t.db, org, { targetType: type, targetId: id, action: 'library_item.created' });
    expect((await onlyEvent(org)).subject).toEqual({
      type,
      id,
      name: 'Welcome video',
      status: 'active',
    });
  });

  it('names a unit by its name', async () => {
    const org = await seedOrganisation(t.db);
    const unitId = await seedUnit(t.db, org, { name: 'Sales' });
    await seedEvent(t.db, org, { targetType: 'unit', targetId: unitId, action: 'unit.created' });
    expect((await onlyEvent(org)).subject).toEqual({
      type: 'unit',
      id: unitId,
      name: 'Sales',
      status: 'active',
    });
  });

  it('names a sign-in group mapping by its group path, in its own organisation only', async () => {
    const org = await seedOrganisation(t.db);
    const mapped = async (organisationId: string) => {
      const [row] = await t.db
        .insert(schema.groupRoleMappings)
        .values({ organisationId, groupPath: '/Staff/Editors', role: 'author' })
        .returning();
      await seedEvent(t.db, org, {
        action: 'group_role_mapping.created',
        targetType: 'group_role_mapping',
        targetId: row.id,
      });
      return row.id;
    };
    const ours = await mapped(org);
    const theirs = await mapped(await seedOrganisation(t.db));

    const { events } = await pageOf(t.db, org);
    const subjects = events.map((event) => event.subject);
    const type = 'group_role_mapping';
    expect(subjects).toHaveLength(2);
    expect(subjects).toContainEqual({ type, id: ours, name: '/Staff/Editors', status: 'active' });
    expect(subjects).toContainEqual({ type, id: theirs, name: null, status: 'deleted' });
  });

  it('names a directory sync token by its label, and says when it was revoked', async () => {
    const org = await seedOrganisation(t.db);
    const live = await seedToken(t.db, org, { label: 'Entra' });
    const revoked = await seedToken(t.db, org, { label: null, revoked: true });
    await seedEvent(t.db, org, {
      actorType: 'scim_token',
      actorId: live,
      targetType: 'scim_token',
      targetId: revoked,
      action: 'scim_token.revoked',
    });
    const event = await onlyEvent(org);
    expect(event.actor).toEqual({ type: 'scim_token', id: live, name: 'Entra', status: 'active' });
    expect(event.subject).toEqual({
      type: 'scim_token',
      id: revoked,
      name: null,
      status: 'revoked',
    });
  });

  it('names an LTI tool by its name, also after it was removed', async () => {
    const org = await seedOrganisation(t.db);
    const { id } = await seedLtiTool(t.db, org, { name: 'Practice coach' });
    const target = { targetType: 'lti_tool', targetId: id };
    await seedEvent(t.db, org, { ...target, action: 'lti_tool.registered' });
    const tool = { type: 'lti_tool', id, name: 'Practice coach' };
    expect((await onlyEvent(org)).subject).toEqual({ ...tool, status: 'active' });
    await t.db.update(schema.ltiTools).set({ removedAt: new Date() });
    expect((await onlyEvent(org)).subject).toEqual({ ...tool, status: 'removed' });
  });

  it('answers an LTI platform key without a name, and as deleted once it is dropped', async () => {
    const org = await seedOrganisation(t.db);
    const [{ kid: id }] = await t.db
      .insert(schema.ltiPlatformKeys)
      .values({ publicJwk: {}, sealedPrivateKey: 'v1.sealed' })
      .returning();
    const target = { targetType: 'lti_platform_key', targetId: id };
    await seedEvent(t.db, org, { ...target, action: 'lti_key.rotated' });
    const key = { type: 'lti_platform_key', id, name: null };
    expect((await onlyEvent(org)).subject).toEqual({ ...key, status: 'active' });
    await t.db.delete(schema.ltiPlatformKeys);
    expect((await onlyEvent(org)).subject).toEqual({ ...key, status: 'deleted' });
  });

  it('names a course by its title and a video by its file, until the file is let go', async () => {
    const org = await seedOrganisation(t.db);
    const courseId = await seedCourse(t.db, org);
    const video = await seedVideo(t.db, org, courseId, READY);
    const { courses, videos } = schema;
    const [course] = await t.db.select().from(courses).where(eq(courses.id, courseId));
    await seedEvent(t.db, org, { targetType: 'course', targetId: courseId });
    await seedEvent(t.db, org, { targetType: 'video', targetId: video.id });
    const subjects = async () =>
      new Map((await pageOf(t.db, org)).events.map(({ subject }) => [subject.type, subject]));
    const before = await subjects();
    expect(before.get('course')).toMatchObject({ name: course.title, status: 'active' });
    expect(before.get('video')).toMatchObject({ name: video.fileName, status: 'active' });
    await t.db.update(videos).set({ state: 'deleting' }).where(eq(videos.id, video.id));
    expect((await subjects()).get('video')).toMatchObject({ status: 'deleted' });
  });

  it('answers no actor when none was recorded', async () => {
    const org = await seedOrganisation(t.db);
    await seedEvent(t.db, org, { actorId: null });
    expect((await onlyEvent(org)).actor).toBeNull();
  });

  it('never names a party from another organisation, even by its own id', async () => {
    const mine = await seedOrganisation(t.db);
    const theirs = await seedOrganisation(t.db);
    const person = await seedPerson(t.db, theirs, { displayName: 'Not yours' });
    const group = await seedGroup(t.db, theirs, { name: 'Not yours' });
    const token = await seedToken(t.db, theirs, { label: 'Not yours' });
    const tool = await seedLtiTool(t.db, theirs, { name: 'Not yours' });
    const unit = await seedUnit(t.db, theirs, { name: 'Not yours' });
    await seedEvent(t.db, mine, { actorId: person, targetType: 'group', targetId: group });
    await seedEvent(t.db, mine, { actorId: person, targetType: 'unit', targetId: unit });
    await seedEvent(t.db, mine, {
      actorType: 'scim_token',
      actorId: token,
      targetType: 'scim_token',
      targetId: token,
    });
    await seedEvent(t.db, mine, { actorId: person, targetType: 'lti_tool', targetId: tool.id });
    const course = await seedCourse(t.db, theirs);
    const video = await seedVideo(t.db, theirs, course, READY);
    await seedEvent(t.db, mine, { actorId: person, targetType: 'course', targetId: course });
    await seedEvent(t.db, mine, { actorId: person, targetType: 'video', targetId: video.id });
    const { events } = await pageOf(t.db, mine);
    const parties = events.flatMap((event) => [event.actor, event.subject]);
    expect(parties.map((party) => party?.status)).toEqual(Array(12).fill('deleted'));
    expect(parties.map((party) => party?.name)).toEqual(Array(12).fill(null));
  });

  it('answers a subject type this version cannot name as unknown, keeping its type', async () => {
    const org = await seedOrganisation(t.db);
    const targetId = crypto.randomUUID();
    await t.db.execute(sql`
      insert into audit_events (organisation_id, action, target_type, target_id)
      values (${org}, 'certificate.issued', 'certificate', ${targetId})`);
    expect((await onlyEvent(org)).subject).toEqual({
      type: 'certificate',
      id: targetId,
      name: null,
      status: 'unknown',
    });
  });
});
