import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LINK_CONTENT, VIDEO_CONTENT } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';

const { attempts, courses, enrolments, organisations } = schema;

type NewCourse = typeof courses.$inferInsert;

const LINK = LINK_CONTENT;
const VIDEO = VIDEO_CONTENT;
const SCORM = { kind: 'scorm', completionRule: 'content_reports' } as const;
const CMI5 = { ...SCORM, kind: 'cmi5' } as const;

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const addCourse = (values: Partial<NewCourse>, organisationId = org) =>
  t.db
    .insert(courses)
    .values({ organisationId, title: 'A course', ...values } as NewCourse)
    .returning();

async function seedEnrolment(organisationId = org, course: Partial<NewCourse> = LINK) {
  const [{ id: courseId }] = await addCourse(course, organisationId);
  const userId = await seedPerson(t.db, organisationId);
  const [{ id }] = await t.db
    .insert(enrolments)
    .values({ organisationId, userId, courseId })
    .returning();
  return { id, courseId, userId, organisationId };
}

describe('course content', () => {
  it('can be missing, for a course that is still being set up', async () => {
    const [course] = await addCourse({});
    expect(course).toMatchObject({ kind: null, contentUrl: null, completionRule: null });
  });

  it.each([
    ['a link completed by confirming', LINK],
    ['a link completed by opening', { ...LINK, completionRule: 'on_open' }],
    ['a video with a duration', VIDEO],
    ['a video whose duration is not known yet', { ...VIDEO, durationSeconds: null }],
    ['a video of a whole day, the most the API allows', { ...VIDEO, durationSeconds: 86_400 }],
    ['an uploaded SCORM package, which has no address', SCORM],
    ['an uploaded cmi5 package, which has no address', CMI5],
  ])('accepts %s', async (_, values) => {
    expect(await sqlStateOf(addCourse(values as Partial<NewCourse>))).toBeUndefined();
  });

  it.each([
    ['an empty title', { title: '' }],
    ['a title longer than 200 characters', { title: 'a'.repeat(201) }],
    ['a kind outside the list', { ...LINK, kind: 'game' }],
    ['a link with no address', { ...LINK, contentUrl: null }],
    ['a video with no address', { ...VIDEO, contentUrl: null }],
    ['an address with no kind', { contentUrl: LINK.contentUrl }],
    ['a kind with no completion rule', { ...LINK, completionRule: null }],
    ['a link completed by watching', { ...LINK, completionRule: 'watched_share' }],
    ['a link with a duration', { ...LINK, durationSeconds: 60 }],
    ['a link with a watched share', { ...LINK, completionPercent: 90 }],
    ['a video completed by confirming', { ...VIDEO, completionRule: 'on_confirm' }],
    ['a video with no watched share', { ...VIDEO, completionPercent: null }],
    ['a watched share of zero', { ...VIDEO, completionPercent: 0 }],
    ['a watched share above 100', { ...VIDEO, completionPercent: 101 }],
    ['a SCORM package with an address', { ...SCORM, contentUrl: LINK.contentUrl }],
    ['a cmi5 package with an address', { ...CMI5, contentUrl: LINK.contentUrl }],
    ['a SCORM package completed by opening', { ...SCORM, completionRule: 'on_open' }],
    ['a SCORM package with a duration', { ...SCORM, durationSeconds: 60 }],
    ['a duration of zero', { ...VIDEO, durationSeconds: 0 }],
    ['a duration longer than a day', { ...VIDEO, durationSeconds: 86_401 }],
    ['a javascript address', { ...LINK, contentUrl: 'javascript:alert(1)' }],
    [
      'an address longer than 2048 characters',
      { ...LINK, contentUrl: `https://e.test/${'a'.repeat(2048)}` },
    ],
  ])('rejects %s', async (_, values) => {
    expect(await sqlStateOf(addCourse(values as Partial<NewCourse>))).toBe(SQLSTATE.check);
  });
});

describe('a later kind whose content is a stored file', () => {
  const undo = new Error('undo');

  // Its migration makes these two checks again with the new kind in them, and no other.
  it('needs no address', async () => {
    const stored = t.db.transaction(async (tx) => {
      await tx.execute(sql`alter table courses
        drop constraint courses_kind_known, drop constraint courses_rule_fits_kind`);
      await tx.execute(sql`insert into courses (organisation_id, title, kind, completion_rule)
        values (${org}, 'A package', 'package', 'package_reports')`);
      throw undo;
    });
    await expect(stored).rejects.toBe(undo);
  });
});

describe('a published course', () => {
  it.each([
    ['has content', {}],
    ['has a duration when it is a video', { ...VIDEO, durationSeconds: null }],
  ])('%s', async (_, values) => {
    const state = await sqlStateOf(addCourse({ ...values, published: true } as Partial<NewCourse>));
    expect(state).toBe(SQLSTATE.check);
  });

  it('is accepted with a link', async () => {
    expect(await sqlStateOf(addCourse({ ...LINK, published: true }))).toBeUndefined();
  });
});

describe('deleting', () => {
  it('a course with an enrolment is refused by the database', async () => {
    const { courseId } = await seedEnrolment();
    const state = await sqlStateOf(t.db.delete(courses).where(eq(courses.id, courseId)));
    expect(state).toBe(SQLSTATE.foreignKey);
  });

  it('a course nobody is enrolled in works', async () => {
    const [{ id }] = await addCourse(LINK);
    expect(await sqlStateOf(t.db.delete(courses).where(eq(courses.id, id)))).toBeUndefined();
  });

  it('an organisation removes its courses, enrolments and attempts', async () => {
    const other = await seedOrganisation(t.db);
    const enrolment = await seedEnrolment(other);
    await t.db.insert(attempts).values({ organisationId: other, enrolmentId: enrolment.id });

    await t.db.delete(organisations).where(eq(organisations.id, other));

    const left = await t.db.select().from(attempts).where(eq(attempts.organisationId, other));
    expect(left).toEqual([]);
  });

  it('a person removes their enrolments and attempts', async () => {
    const enrolment = await seedEnrolment();
    await t.db.insert(attempts).values({ organisationId: org, enrolmentId: enrolment.id });

    await t.db.delete(schema.users).where(eq(schema.users.id, enrolment.userId));

    const left = await t.db.select().from(attempts).where(eq(attempts.enrolmentId, enrolment.id));
    expect(left).toEqual([]);
  });
});

describe('an attempt', () => {
  it('starts at nothing done, with no completion time', async () => {
    const enrolment = await seedEnrolment();
    const [attempt] = await t.db
      .insert(attempts)
      .values({ organisationId: org, enrolmentId: enrolment.id })
      .returning();
    expect(attempt).toMatchObject({
      number: 1,
      progress: 0,
      timeSpentSeconds: 0,
      state: {},
      completedAt: null,
    });
  });

  it('cannot exist twice with the same number for one enrolment', async () => {
    const enrolment = await seedEnrolment();
    const add = () =>
      t.db.insert(attempts).values({ organisationId: org, enrolmentId: enrolment.id });
    await add();
    expect(await sqlStateOf(add())).toBe(SQLSTATE.unique);
  });

  it('cannot belong to another organisation than its enrolment', async () => {
    const other = await seedOrganisation(t.db);
    const enrolment = await seedEnrolment();
    const state = await sqlStateOf(
      t.db.insert(attempts).values({ organisationId: other, enrolmentId: enrolment.id }),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });

  it.each([
    ['progress above 1', { progress: 1.01 }],
    ['progress below 0', { progress: -0.01 }],
    ['negative time spent', { timeSpentSeconds: -1 }],
    ['a number below 1', { number: 0 }],
  ])('rejects %s', async (_, values) => {
    const enrolment = await seedEnrolment();
    const state = await sqlStateOf(
      t.db.insert(attempts).values({ organisationId: org, enrolmentId: enrolment.id, ...values }),
    );
    expect(state).toBe(SQLSTATE.check);
  });
});

describe('the indexes the lists and the heartbeat rely on', () => {
  // Room on each page lets a report rewrite its row in place.
  it('leave room on each attempts page', async () => {
    const found = await t.db.execute(
      sql`select reloptions from pg_class where relname = 'attempts'`,
    );
    expect(found.rows).toEqual([{ reloptions: ['fillfactor=85'] }]);
  });

  const indexesOf = async (table: string) => {
    const found = await t.db.execute(
      sql`select indexname, indexdef from pg_indexes where tablename = ${table}`,
    );
    return (found.rows as { indexname: string; indexdef: string }[]).map((row) => row.indexdef);
  };

  it('page a person’s enrolments and a course’s enrolments by enrolment time', async () => {
    const defs = await indexesOf('enrolments');
    expect(defs.some((def) => def.includes('(user_id, created_at, id)'))).toBe(true);
    expect(defs.some((def) => def.includes('(course_id, created_at, id)'))).toBe(true);
  });

  // An index on a column the heartbeat writes would turn every report into an index write.
  it('leave every column a progress report writes out of the attempts indexes', async () => {
    const defs = (await indexesOf('attempts')).join('\n');
    for (const column of [
      'progress',
      'time_spent_seconds',
      'state',
      'last_activity_at',
      'completed_at',
    ]) {
      expect(defs).not.toContain(column);
    }
  });
});
