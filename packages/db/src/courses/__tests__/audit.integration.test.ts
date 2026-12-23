import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LINK_CONTENT, seedCourse, seedEnrolment } from '../../__tests__/course-seeds.js';
import { seedItem, seedModule } from '../../__tests__/module-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import { type AuditActor } from '../../audit.js';
import * as schema from '../../schema.js';
import { createCourse, setPublished, updateCourse } from '../authoring.js';
import { deleteCourse } from '../delete.js';

const { auditEvents } = schema;
const NO_TOOL = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a99';

let t: OpenTestDb;
let author: AuditActor;

beforeAll(async () => {
  t = await openTestDb();
  const organisationId = await seedOrganisation(t.db);
  author = { organisationId, id: crypto.randomUUID(), requestId: 'req-1' };
});

afterAll(async () => {
  await t.close();
});

const recordsOf = (id: string) =>
  t.db
    .select({
      action: auditEvents.action,
      actorId: auditEvents.actorId,
      targetType: auditEvents.targetType,
      details: auditEvents.details,
    })
    .from(auditEvents)
    .where(eq(auditEvents.targetId, id))
    .orderBy(asc(auditEvents.createdAt));
const said = async (id: string) =>
  (await recordsOf(id)).map(({ action, details }) => [action, details]);
const seeded = (changes = {}) => seedCourse(t.db, author.organisationId, changes);

const LTI = { kind: 'lti', contentUrl: '', completionRule: 'tool_reports', ltiToolId: NO_TOOL };

describe('who did what to a course', () => {
  it('names who made it, and nothing of what they wrote', async () => {
    const values = { title: 'Secret plans', description: 'Ours', content: null };
    const course = await createCourse(t.db, author, values);
    expect(await recordsOf(course.id)).toEqual([
      { action: 'course.created', actorId: author.id, targetType: 'course', details: {} },
    ]);
  });

  it('says nothing of a course that was refused', async () => {
    const before = await t.db.$count(auditEvents);
    const content = LTI as Parameters<typeof createCourse>[2]['content'];
    expect(
      await createCourse(t.db, author, { title: 'No tool', description: null, content }),
    ).toBeUndefined();
    expect(await t.db.$count(auditEvents)).toBe(before);
  });

  it('names the fields that changed, not the ones sent again as they were', async () => {
    const id = await seeded({ title: 'Before', category: 'Sales' });
    await updateCourse(t.db, author, id, {
      title: 'After',
      category: 'Sales',
      content: { ...LINK_CONTENT, contentUrl: 'https://example.test/other' },
    });
    expect(await said(id)).toEqual([['course.updated', { changed: ['title', 'content'] }]]);
  });

  it('says nothing when a save changes nothing, or is refused', async () => {
    const id = await seeded({ title: 'Same' });
    await updateCourse(t.db, author, id, { title: 'Same', content: LINK_CONTENT });
    const refused = await updateCourse(t.db, author, id, {
      content: {
        kind: 'video',
        contentUrl: 'https://example.test/v.mp4',
        completionRule: 'on_open',
      },
    });
    expect(refused).toEqual({ status: 'not_launchable' });
    expect(await said(id)).toEqual([]);
  });

  it('records publishing and unpublishing once each, however often it is asked', async () => {
    const id = await seeded({ published: false });
    for (const published of [true, true, false, false]) {
      expect(await setPublished(t.db, author, id, published)).toMatchObject({
        status: 'updated',
        course: { published },
      });
    }
    expect(await said(id)).toEqual([
      ['course.published', {}],
      ['course.unpublished', {}],
    ]);
  });

  it('does the same for a course made of modules', async () => {
    const empty = { kind: null, contentUrl: null, completionRule: null, hasModules: true };
    const id = await seeded({ published: false, ...empty });
    expect(await setPublished(t.db, author, id, true)).toEqual({ status: 'not_launchable' });
    const { organisationId } = author;
    await seedItem(t.db, await seedModule(t.db, { organisationId, courseId: id }), 0);
    for (const published of [true, true, false, false]) {
      expect(await setPublished(t.db, author, id, published)).toMatchObject({
        status: 'updated',
      });
    }
    expect(await said(id)).toEqual([
      ['course.published', {}],
      ['course.unpublished', {}],
    ]);
  });

  it('keeps the record and the name of a course that is gone, and has none for one that stays', async () => {
    const gone = await seeded({ title: 'Fire safety' });
    const enrolment = await seedEnrolment(t.db, author.organisationId);
    expect(await deleteCourse(t.db, author, gone)).toBe('deleted');
    expect(await deleteCourse(t.db, author, enrolment.courseId)).toBe('has_enrolments');
    expect(await said(gone)).toEqual([['course.deleted', { name: 'Fire safety' }]]);
    expect(await said(enrolment.courseId)).toEqual([]);
  });

  it('says nothing of a course in another organisation', async () => {
    const id = await seedCourse(t.db, await seedOrganisation(t.db), { published: false });
    await updateCourse(t.db, author, id, { title: 'Mine' });
    await setPublished(t.db, author, id, true);
    await deleteCourse(t.db, author, id);
    expect(await said(id)).toEqual([]);
  });
});
