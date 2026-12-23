import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unnamed } from '../../../__tests__/course-seeds.js';
import { newPackage } from '../../../__tests__/scorm-seeds.js';
import { openRealPostgres, type RealPostgres } from '../../../__tests__/real-postgres.js';
import { addLibraryItem, updateLibraryItem } from '../../../library/index.js';
import * as schema from '../../../schema.js';
import { type Database } from '../../../sign-in.js';
import { setPublished } from '../../authoring.js';
import { addScormPackage } from '../../scorm/index.js';
import { findCourseModules, saveCourseModules } from '../index.js';

const { auditEvents, courseItems, courses, organisations, scormPackages } = schema;

// The in-process database has one connection. These need TEST_POSTGRES_URL, as CI sets it.
const url = process.env.TEST_POSTGRES_URL;
const ROUNDS = 20;
const AT_ONCE = 6;
const LINK = {
  kind: 'link',
  contentUrl: 'https://example.test/page',
  completionRule: 'on_confirm',
} as const;

const EMPTY = { kind: null, contentUrl: null, completionRule: null };

// Without this, dropping the variable from CI would skip every test below and stay green.
it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)('two authors at once, on real Postgres', { timeout: 120_000 }, () => {
  let pg: RealPostgres;
  let db: Database;
  let organisationId: string;

  beforeAll(async () => {
    pg = await openRealPostgres(url ?? '', 'course_modules_races');
    db = pg.db;
    [{ id: organisationId }] = await db.insert(organisations).values({ name: 'races' }).returning();
  });

  afterAll(async () => {
    await pg.close();
  });

  const actor = () => ({ id: null, organisationId, requestId: null });
  const newCourse = async (values: Partial<typeof courses.$inferInsert> = LINK) =>
    (
      await db
        .insert(courses)
        .values({ organisationId, title: 'Course', ...values })
        .returning()
    )[0].id;
  const save = (courseId: string, revision: number, title: string, items = 2) =>
    saveCourseModules(db, actor(), {
      courseId,
      revision,
      modules: [
        {
          title,
          items: Array.from({ length: items }, () => ({ title, description: null, content: LINK })),
        },
      ],
    });

  it('saves one of them, and the others are told', async () => {
    const courseId = await newCourse();
    for (let round = 0; round < ROUNDS; round += 1) {
      const names = Array.from({ length: AT_ONCE }, (_, at) => `author ${round}.${at}`);
      const results = await Promise.all(names.map((name) => save(courseId, round, name)));

      const saved = results.filter(({ status }) => status === 'saved');
      const told = results.filter(({ status }) => status === 'modules_changed');
      expect([saved.length, told.length]).toEqual([1, AT_ONCE - 1]);

      const winner = names[results.findIndex(({ status }) => status === 'saved')];
      const { revision, modules } = (await findCourseModules(db, organisationId, courseId))!;
      expect(revision).toBe(round + 1);
      expect(modules.map(({ title }) => title)).toEqual([winner]);
      expect(modules[0].items.map(({ title }) => title)).toEqual([winner, winner]);
    }
    const events = await db.select().from(auditEvents).where(eq(auditEvents.targetId, courseId));
    expect(events).toHaveLength(ROUNDS);
  });

  it('never shows half of a save to someone who reads', async () => {
    const courseId = await newCourse();
    await save(courseId, 0, 'save 0', 1);
    let saving = true;
    const saves = (async () => {
      for (let revision = 1; revision <= ROUNDS; revision += 1) {
        await save(courseId, revision, `save ${revision}`, revision + 1);
      }
      saving = false;
    })();
    while (saving) {
      const { revision, modules } = (await findCourseModules(db, organisationId, courseId))!;
      expect(modules.map(({ title }) => title)).toEqual([`save ${revision - 1}`]);
      expect(modules[0].items).toHaveLength(revision);
    }
    await saves;
  });

  it('copies an item of the library whole while someone changes it there', async () => {
    const after = { ...LINK, contentUrl: 'https://example.test/after' };
    for (let round = 0; round < ROUNDS; round += 1) {
      const { id: libraryItemId } = await addLibraryItem(db, actor(), {
        title: 'Before',
        description: null,
        content: LINK,
        thumbnailUrl: null,
      });
      const ids = await Promise.all([newCourse(EMPTY), newCourse(EMPTY)]);
      const [changed, ...saved] = await Promise.all([
        updateLibraryItem(db, actor(), libraryItemId, { title: 'After', content: after }),
        ...ids.map((courseId) =>
          saveCourseModules(db, actor(), {
            courseId,
            revision: 0,
            modules: [{ title: 'One', items: [{ libraryItemId }] }],
          }),
        ),
      ]);
      expect([changed?.title, ...saved.map(({ status }) => status)]).toEqual([
        'After',
        'saved',
        'saved',
      ]);
      for (const courseId of ids) {
        const { modules } = (await findCourseModules(db, organisationId, courseId))!;
        const [{ title, contentUrl }] = modules[0].items;
        expect([
          ['Before', LINK.contentUrl],
          ['After', after.contentUrl],
        ]).toContainEqual([title, contentUrl]);
      }
    }
  });

  it('divides a course and publishes it, whichever comes first', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const courseId = await newCourse();
      const [divided, published] = await Promise.all([
        save(courseId, 0, 'Divided'),
        setPublished(db, unnamed(organisationId), courseId, true),
      ]);
      const [course] = await db.select().from(courses).where(eq(courses.id, courseId));
      const outcome = [divided.status, published.status, course.hasModules, course.published];
      expect(outcome).toEqual(['saved', 'updated', true, true]);
    }
  });

  it('never publishes a course whose last item was taken out at that moment', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const courseId = await newCourse();
      await save(courseId, 0, 'Module', 1);
      const [emptied, published] = await Promise.all([
        saveCourseModules(db, actor(), { courseId, revision: 1, modules: [] }),
        setPublished(db, unnamed(organisationId), courseId, true),
      ]);
      expect([
        ['saved', 'not_launchable'],
        ['not_launchable', 'updated'],
      ]).toContainEqual([emptied.status, published.status]);
    }
  });

  it('either divides a course or takes its new package, and tells the other', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const courseId = await newCourse({
        kind: 'scorm',
        contentUrl: null,
        completionRule: 'content_reports',
      });
      const kept = [{ id: courseId, title: 'Kept', description: null }];
      const [divided, added] = await Promise.all([
        saveCourseModules(db, actor(), {
          courseId,
          revision: 0,
          modules: [{ id: courseId, title: 'First', items: kept }],
        }),
        addScormPackage(db, actor(), newPackage(courseId)),
      ]);
      expect([
        ['saved', 'has_modules'],
        ['modules_changed', 'added'],
      ]).toContainEqual([divided.status, added.status]);
      const [course] = await db.select().from(courses).where(eq(courses.id, courseId));
      expect(course.hasModules).toBe(divided.status === 'saved');
      const packages = await db
        .select({ itemId: scormPackages.itemId })
        .from(scormPackages)
        .where(eq(scormPackages.courseId, courseId));
      expect(packages).toEqual(added.status === 'added' ? [{ itemId: null }] : []);
    }
  });

  it('gives packages that arrive together an item and a place each', async () => {
    const courseId = await newCourse();
    const first = await save(courseId, 0, 'Module', 1);
    const moduleId = first.status === 'saved' ? first.course.modules[0].id : '';
    const target = { moduleId };
    const uploads = Array.from({ length: AT_ONCE }, () =>
      addScormPackage(db, actor(), newPackage(courseId, { target })),
    );
    const results = await Promise.all(uploads);
    expect(results.map(({ status }) => status)).toEqual(Array(AT_ONCE).fill('added'));

    const { revision } = (await findCourseModules(db, organisationId, courseId))!;
    expect(revision).toBe(1 + AT_ONCE);
    const rows = await db
      .select({ position: courseItems.position })
      .from(courseItems)
      .where(eq(courseItems.moduleId, moduleId));
    const positions = rows.map(({ position }) => position).sort((a, b) => a - b);
    expect(positions).toEqual(Array.from({ length: AT_ONCE + 1 }, (_, at) => at));
  });

  it('never loses an upload to a save that did not know of it', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const courseId = await newCourse();
      const first = await save(courseId, 0, 'Module', 1);
      const module = (first.status === 'saved' ? first.course.modules : [])[0];
      const target = { moduleId: module.id };
      const [saved, added] = await Promise.all([
        saveCourseModules(db, actor(), {
          courseId,
          revision: 1,
          modules: [{ id: module.id, title: 'Renamed', items: [] }],
        }),
        addScormPackage(db, actor(), newPackage(courseId, { target })),
      ]);
      expect(added.status).toBe('added');
      const { modules } = (await findCourseModules(db, organisationId, courseId))!;
      expect(modules[0].items.map(({ kind }) => kind)).toEqual(
        saved.status === 'saved' ? ['scorm'] : ['link', 'scorm'],
      );
    }
  });
});
