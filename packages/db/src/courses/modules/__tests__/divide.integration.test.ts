import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  COACH_CONTENT,
  LINK_CONTENT,
  ROLEPLAY_CONTENT,
  seedCourse,
  seedEnrolment,
  stored,
  VIDEO_CONTENT,
  unnamed,
} from '../../../__tests__/course-seeds.js';
import { seedCmi5Package } from '../../../__tests__/cmi5-seeds.js';
import { seedLtiTool } from '../../../__tests__/lti-seeds.js';
import { seedScormPackage } from '../../../__tests__/scorm-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';
import { updateCourse } from '../../authoring.js';
import { findCourseModules, moduleTotals, saveCourseModules, type SentModule } from '../index.js';
import { canBeItem, OPENED_ITEM_KINDS } from '../values.js';

const { attempts, scormPackages } = schema;

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const read = async (courseId: string) => (await findCourseModules(t.db, org, courseId))!;
const save = (courseId: string, modules: SentModule[], revision = 0) =>
  saveCourseModules(
    t.db,
    { id: null, organisationId: org, requestId: null },
    { courseId, revision, modules },
  );
const kept = (id: string) => ({ id, title: 'Kept', description: null });
const added = { title: 'Added', description: null, content: LINK_CONTENT };

describe('a course from before modules', () => {
  it('reads as one module with one item, both under its own id', async () => {
    const id = await seedCourse(t.db, org, { ...VIDEO_CONTENT, title: 'Film', published: false });
    expect(await read(id)).toEqual({
      courseId: id,
      revision: 0,
      canChange: true,
      modules: [
        {
          id,
          title: null,
          items: [
            {
              ...VIDEO_CONTENT,
              id,
              title: 'Film',
              description: null,
              launchTargetId: null,
              started: false,
            },
          ],
        },
      ],
    });
  });

  it('reads as no modules while it has no content', async () => {
    const empty = { published: false, kind: null, contentUrl: null, completionRule: null };
    const id = await seedCourse(t.db, org, empty);
    expect(await read(id)).toMatchObject({ modules: [], canChange: true });
    expect(await save(id, [])).toMatchObject({ status: 'saved', counts: null });
    expect((await stored.course(t.db, id)).hasModules).toBe(false);
  });

  it('keeps both ids and its content when it is divided', async () => {
    const id = await seedCourse(t.db, org, { ...VIDEO_CONTENT, published: false });
    const result = await save(id, [{ id, title: 'First', items: [kept(id), added] }]);

    expect(result).toMatchObject({ status: 'saved', course: { revision: 1 } });
    const { modules } = await read(id);
    expect(modules).toMatchObject([
      { id, title: 'First', items: [{ ...VIDEO_CONTENT, id, title: 'Kept' }, { title: 'Added' }] },
    ]);
    expect(await stored.course(t.db, id)).toMatchObject({
      hasModules: true,
      kind: null,
      contentUrl: null,
      durationSeconds: null,
    });
  });

  it('can be divided without what it held', async () => {
    const id = await seedCourse(t.db, org, { published: false });
    expect(await save(id, [{ title: 'New', items: [added] }])).toMatchObject({ status: 'saved' });
    expect((await read(id)).modules).toMatchObject([{ title: 'New', items: [{ title: 'Added' }] }]);
  });

  it('takes its packages along', async () => {
    const id = await seedCourse(t.db, org, {
      published: false,
      kind: 'scorm',
      contentUrl: null,
      completionRule: 'content_reports',
    });
    await seedScormPackage(t.db, org, id);
    await save(id, [{ id, title: 'First', items: [kept(id)] }], 1);
    const packages = await t.db.select().from(scormPackages).where(eq(scormPackages.courseId, id));
    expect(packages).toMatchObject([{ itemId: id, version: 1 }]);
  });

  it('is not divided once someone has started it', async () => {
    const enrolment = await seedEnrolment(t.db, org, { published: false });
    await t.db.insert(attempts).values({ organisationId: org, enrolmentId: enrolment.id });
    const id = enrolment.courseId;

    expect(await read(id)).toMatchObject({
      canChange: false,
      modules: [{ items: [{ started: true }] }],
    });
    expect(await save(id, [{ id, title: 'First', items: [kept(id)] }])).toEqual({
      status: 'started',
    });
    expect((await stored.course(t.db, id)).kind).toBe('link');
  });

  it('can be divided while it is published, as long as something is left to open', async () => {
    const id = await seedCourse(t.db, org);
    expect((await read(id)).canChange).toBe(true);
    expect(await save(id, [{ id, title: 'First', items: [] }])).toEqual({
      status: 'not_launchable',
    });
    expect(await save(id, [{ id, title: 'First', items: [kept(id)] }])).toMatchObject({
      status: 'saved',
    });
    expect(await stored.course(t.db, id)).toMatchObject({ hasModules: true, published: true });
  });
});

describe('a save from before the content of an undivided course changed', () => {
  const newAddress = { ...LINK_CONTENT, contentUrl: 'https://example.test/newer' };
  it.each([
    [
      'another address',
      (id: string) => updateCourse(t.db, unnamed(org), id, { content: newAddress }),
    ],
    ['a SCORM package', (id: string) => seedScormPackage(t.db, org, id)],
    ['a cmi5 package', (id: string) => seedCmi5Package(t.db, org, id)],
  ])('is refused after %s, and the newer content stays', async (_, change) => {
    const id = await seedCourse(t.db, org, { published: false });
    const { revision } = await read(id);
    await change(id);
    const newer = await stored.course(t.db, id);

    const older = [{ id, title: 'First', items: [{ ...kept(id), content: LINK_CONTENT }] }];
    expect(await save(id, older, revision)).toMatchObject({ status: 'modules_changed' });
    expect(await stored.course(t.db, id)).toEqual(newer);
    const again = await save(id, [{ id, title: 'First', items: [kept(id)] }], revision + 1);
    expect(again).toMatchObject({ status: 'saved' });
  });

  it('is taken when only the name of the course changed', async () => {
    const id = await seedCourse(t.db, org, { published: false });
    await updateCourse(t.db, unnamed(org), id, { title: 'Renamed' });
    expect(await save(id, [{ id, title: 'First', items: [kept(id)] }])).toMatchObject({
      status: 'saved',
    });
  });
});

describe('dividing a course of each kind', () => {
  const toolCourse = async () => {
    const { id: ltiToolId } = await seedLtiTool(t.db, org);
    const contentUrl = 'https://tool.example.test/start';
    return { kind: 'lti', contentUrl, completionRule: 'tool_reports', ltiToolId } as const;
  };
  const PACKAGE = { contentUrl: null, completionRule: 'content_reports' } as const;
  // Every kind there is: one added later fails here until someone says what dividing it does.
  const CONTENT = {
    link: () => LINK_CONTENT,
    video: () => VIDEO_CONTENT,
    coach: () => COACH_CONTENT,
    roleplay: () => ROLEPLAY_CONTENT,
    scorm: () => ({ ...PACKAGE, kind: 'scorm' }),
    cmi5: () => ({ ...PACKAGE, kind: 'cmi5' }),
    lti: toolCourse,
  } satisfies Record<(typeof schema.COURSE_KINDS)[number], () => object>;
  const divided = async (kind: (typeof schema.COURSE_KINDS)[number]) => {
    const id = await seedCourse(t.db, org, { ...(await CONTENT[kind]()), published: false });
    const { canChange } = await read(id);
    const result = await save(id, [{ id, title: 'First', items: [kept(id)] }]);
    return { id, canChange, result };
  };

  it.each(OPENED_ITEM_KINDS)('makes %s its first item', async (kind) => {
    const { id, canChange, result } = await divided(kind);
    expect(canChange).toBe(true);
    expect(result).toMatchObject({ status: 'saved', course: { modules: [{ items: [{ kind }] }] } });
    expect(await stored.course(t.db, id)).toMatchObject({ hasModules: true, kind: null });
  });

  it.each(['coach', 'roleplay'] as const)(
    'is refused for a %s: nobody could open it',
    async (kind) => {
      const { id, canChange, result } = await divided(kind);
      expect([canChange, result]).toEqual([false, { status: 'not_an_item' }]);
      expect((await read(id)).modules[0].items).toMatchObject([{ kind }]);
      expect(await stored.course(t.db, id)).toMatchObject({ hasModules: false, kind });
    },
  );

  it('refuses what is not an item yet, and still shows it', async () => {
    const { id, canChange, result } = await divided('lti');
    expect([canChange, result]).toEqual([false, { status: 'not_an_item' }]);
    const [module] = (await read(id)).modules;
    expect(module.items).toMatchObject([{ kind: 'lti', ltiToolId: expect.any(String) }]);
    expect(await stored.course(t.db, id)).toMatchObject({ hasModules: false, kind: 'lti' });
    // Not even without it: what the course played would be gone.
    expect(await save(id, [{ title: 'New', items: [added] }])).toEqual({ status: 'not_an_item' });
  });

  it('counts a video without an address as one that is not an item yet', () => {
    const film = { kind: 'video', contentUrl: null } as const;
    expect(canBeItem(film)).toBe(false);
    expect(canBeItem({ ...film, contentUrl: 'https://example.test/film.mp4' })).toBe(true);
  });
});

describe('the counts of a course', () => {
  it('are of what is in it now, and only for one made of modules', async () => {
    const plain = await seedCourse(t.db, org);
    const divided = await seedCourse(t.db, org, { published: false });
    const other = await seedCourse(t.db, org, { published: false });
    const two = { title: 'Two', items: [added, added] };
    await save(divided, [two, { title: 'None', items: [] }]);
    await save(other, [two]);

    const rows = await Promise.all([plain, divided, other].map((id) => stored.course(t.db, id)));
    expect(await moduleTotals(t.db, rows)).toEqual(
      new Map([
        [divided, { modules: 2, items: 2 }],
        [other, { modules: 1, items: 2 }],
      ]),
    );
  });
});
