import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CourseCategoryList,
  Course,
  CourseList,
  CourseModules,
  ErrorBody,
  LibraryList,
  MAX_COURSE_ITEMS,
  MAX_MODULE_ITEMS,
} from '@open-lms/contracts';
import {
  COACH_ITEM,
  ROLEPLAY_ITEM,
  seedCourse,
  seedInModules,
  seedLibraryItem,
  seedLtiTool,
} from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

const LINK = { kind: 'link', url: 'https://example.test/page', completionRule: 'on_confirm' };
const VIDEO = {
  kind: 'video',
  url: 'https://example.test/v.mp4',
  durationSeconds: 600,
  completionPercent: 90,
};

let w: World;
let author: Actor;

beforeAll(async () => {
  w = await openWorld();
  author = await w.actor(['author']);
});

afterAll(async () => {
  await w.close();
});

const codeOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error.code;
const pathOf = (courseId: string) => `/courses/${courseId}/modules`;
const item = (title: string, more: object = {}) => ({ title, content: LINK, ...more });

async function newCourse(content?: object): Promise<string> {
  const res = await author.call('post', '/courses', { title: 'Safety', content });
  return Course.parse(res.body).id;
}

const save = (courseId: string, revision: number, modules: object[]) =>
  author.call('put', pathOf(courseId), { revision, modules });

describe('an item from the library', () => {
  const details = (res: { body: unknown }) => ErrorBody.parse(res.body).error.details;

  it('is copied into the course, and counts for the library', async () => {
    const libraryItemId = await seedLibraryItem(w.db, w.org, { title: 'Guide' });
    const id = await newCourse();
    const res = await save(id, 0, [
      { title: 'One', items: [{ libraryItemId: libraryItemId.toUpperCase() }] },
    ]);
    expect(res.status).toBe(200);
    const [guide] = CourseModules.parse(res.body).modules[0].items;
    expect(guide).toMatchObject({ title: 'Guide', content: { kind: 'link' }, started: false });
    const list = LibraryList.parse((await author.call('get', '/library-items')).body);
    expect(list.items.find((each) => each.id === libraryItemId)?.usedInCourses).toBe(1);

    const kept = [{ title: 'One', items: [{ id: guide.id, title: 'Guide' }] }];
    expect((await save(id, 1, kept)).status).toBe(200);
  });

  it('answers 409 and names it when the library does not offer it', async () => {
    const libraryItemId = await seedLibraryItem(w.db, w.otherOrg);
    const res = await save(await newCourse(), 0, [
      { title: 'One', items: [item('A'), { libraryItemId }] },
    ]);
    expect([res.status, codeOf(res)]).toEqual([409, 'library_item_unavailable']);
    expect(details(res)).toMatchObject([{ path: 'modules.0.items.1.libraryItemId' }]);
  });

  it('counts towards the most a course can hold', async () => {
    const libraryItemId = await seedLibraryItem(w.db, w.org);
    const full = Array.from({ length: MAX_MODULE_ITEMS }, () => ({ libraryItemId }));
    const id = await newCourse();
    const modules = [
      { title: 'One', items: full },
      { title: 'Two', items: full },
    ];
    const over = [...modules, { title: 'Three', items: [{ libraryItemId }] }];
    expect(codeOf(await save(id, 0, over))).toBe('validation_failed');
    expect((await save(id, 0, modules)).status).toBe(200);
  });
});

describe('GET /courses/:courseId/modules', () => {
  it('shows what an LTI course plays, and refuses to divide it', async () => {
    const { id: ltiToolId } = await seedLtiTool(w.db, w.org);
    const url = 'https://tool.example.test/start';
    const id = await seedCourse(w.db, w.org, {
      kind: 'lti',
      contentUrl: url,
      completionRule: 'tool_reports',
      ltiToolId,
    });
    const { canChange, modules } = CourseModules.parse((await author.call('get', pathOf(id))).body);
    expect(canChange).toBe(false);
    expect(modules[0].items[0].content).toEqual({ kind: 'lti', toolId: ltiToolId, url });

    const refused = await save(id, 0, [{ title: 'One', items: [item('A')] }]);
    expect([refused.status, codeOf(refused)]).toEqual([409, 'conflict']);
    const tool = item('Tool', { content: { kind: 'lti', toolId: ltiToolId } });
    const asItem = await save(await newCourse(), 0, [{ title: 'One', items: [tool] }]);
    expect([asItem.status, codeOf(asItem)]).toEqual([400, 'validation_failed']);
  });

  it('answers a course from before as one module with one item', async () => {
    const id = await newCourse(VIDEO);
    const content = { ...VIDEO, file: null };
    const res = await author.call('get', pathOf(id));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      courseId: id,
      revision: 0,
      canChange: true,
      modules: [
        {
          id,
          title: null,
          items: [{ id, title: 'Safety', description: null, content, started: false }],
        },
      ],
    });
  });

  it.each(['get', 'put'] as const)('%s hides a course of another organisation', async (method) => {
    const id = await seedCourse(w.db, w.otherOrg);
    const res = await author.call(method, pathOf(id), { revision: 0, modules: [] });
    expect([res.status, codeOf(res)]).toEqual([404, 'not_found']);
  });
});

describe('PUT /courses/:courseId/modules', () => {
  it('divides a course, and answers what it is now', async () => {
    const id = await newCourse(VIDEO);
    const res = await save(id, 0, [
      { id, title: ' Start ', items: [{ id, title: 'Film', description: 'Watch it' }] },
      { title: 'More', items: [item('Read')] },
    ]);

    expect(res.status).toBe(200);
    const saved = CourseModules.parse(res.body);
    expect(saved).toMatchObject({
      revision: 1,
      modules: [
        { id, title: 'Start', items: [{ id, description: 'Watch it', content: VIDEO }] },
        { title: 'More', items: [{ title: 'Read', description: null, content: LINK }] },
      ],
    });
    expect((await author.call('get', pathOf(id))).body).toEqual(saved);
  });

  it('takes ids in either case', async () => {
    const id = await newCourse(LINK);
    const upper = id.toUpperCase();
    const res = await save(id, 0, [
      { id: upper, title: 'Start', items: [{ id: upper, title: 'Page' }] },
    ]);
    expect(res.status).toBe(200);
    expect(res.body.modules[0].items[0].id).toBe(id);
  });

  it('tells the second of two authors, and keeps what the first saved', async () => {
    const id = await newCourse();
    await save(id, 0, [{ title: 'First', items: [] }]);
    const res = await save(id, 0, [{ title: 'Second', items: [] }]);
    expect([res.status, codeOf(res)]).toEqual([409, 'modules_changed']);
    expect((await author.call('get', pathOf(id))).body.modules[0].title).toBe('First');
  });

  it('answers 404 for an item that is not in this course', async () => {
    const id = await newCourse();
    const res = await save(id, 0, [{ title: 'M', items: [{ id, title: 'Not here' }] }]);
    expect([res.status, codeOf(res)]).toEqual([404, 'not_found']);
  });

  it.each([
    [
      'too many items in a module',
      [{ title: 'M', items: Array(MAX_MODULE_ITEMS + 1).fill(item('A')) }],
    ],
    [
      'too many items in a course',
      Array(3).fill({
        title: 'M',
        items: Array(Math.ceil((MAX_COURSE_ITEMS + 1) / 3)).fill(item('A')),
      }),
    ],
    ['a new item with no content', [{ title: 'M', items: [{ title: 'A' }] }]],
    [
      'a package named as content',
      [{ title: 'M', items: [item('A', { content: { kind: 'scorm' } })] }],
    ],
    [
      'a script address',
      [{ title: 'M', items: [item('A', { content: { kind: 'link', url: 'javascript:1' } })] }],
    ],
  ])('refuses %s, and saves nothing', async (_, modules) => {
    const id = await newCourse();
    expect((await save(id, 0, modules)).status).toBe(400);
    expect((await author.call('get', pathOf(id))).body).toMatchObject({ revision: 0, modules: [] });
  });

  it('writes the counts in the log, and none of the words', async () => {
    const id = await newCourse();
    await save(id, 0, [{ title: 'Quiet plan', items: [item('Quiet page')] }]);
    const lines = w.logLines().filter((line) => line.courseId === id);
    expect(lines).toMatchObject([
      { msg: 'course modules changed', revision: 1, modulesAdded: 1, itemsAdded: 1 },
    ]);
    expect(JSON.stringify(lines)).not.toContain('Quiet');
  });
});

describe('a course made of modules', () => {
  const divided = async () => {
    const id = await newCourse();
    await save(id, 0, [
      { title: 'One', items: [item('A'), item('B')] },
      { title: 'Two', items: [] },
    ]);
    return id;
  };

  it('answers how much is in it, and no content', async () => {
    const id = await divided();
    const course = Course.parse((await author.call('get', `/courses/${id}`)).body);
    expect(course).toMatchObject({ content: null, moduleCounts: { modules: 2, items: 2 } });

    const list = CourseList.parse((await author.call('get', '/courses?limit=100')).body);
    expect(list.items.find((each) => each.id === id)).toEqual(course);
    expect(list.items.filter((each) => each.content !== null && each.moduleCounts)).toEqual([]);
  });

  it('has the same counts in the list by category', async () => {
    const id = await divided();
    await author.call('patch', `/courses/${id}`, { category: 'Counted' });
    const res = await author.call('get', '/course-categories');
    const { items } = CourseCategoryList.parse(res.body);
    expect(items.find(({ category }) => category === 'Counted')?.courses).toMatchObject([
      { id, content: null, moduleCounts: { modules: 2, items: 2 } },
    ]);
  });

  it('refuses content of its own, but not a new name', async () => {
    const id = await divided();
    const refused = await author.call('patch', `/courses/${id}`, { content: LINK });
    expect([refused.status, codeOf(refused)]).toEqual([409, 'conflict']);
    const renamed = await author.call('patch', `/courses/${id}`, { title: 'New' });
    expect(renamed.body).toMatchObject({ title: 'New', moduleCounts: { items: 2 } });
  });

  it.each([COACH_ITEM, ROLEPLAY_ITEM])('is not published with a $kind in it', async (closed) => {
    // Only a course from the database has one: neither saving nor dividing lets it in.
    const { courseId, items } = await seedInModules(w.db, w.org, [
      {},
      { ...closed, title: 'The call' },
    ]);
    await author.call('post', `/courses/${courseId}/unpublish`);

    const res = await author.call('post', `/courses/${courseId}/publish`);

    expect(res.status).toBe(409);
    expect(ErrorBody.parse(res.body).error).toMatchObject({
      code: 'item_not_openable',
      message: expect.stringContaining('The call') as string,
      details: [{ path: items[1], message: 'The call' }],
    });
    const now = await author.call('get', `/courses/${courseId}`);
    expect(Course.parse(now.body).published).toBe(false);
  });

  it('can be published once there is something in it to open', async () => {
    const empty = await newCourse();
    await save(empty, 0, [{ title: 'One', items: [] }]);
    const refused = await author.call('post', `/courses/${empty}/publish`);
    expect([refused.status, codeOf(refused)]).toEqual([409, 'conflict']);

    const res = await author.call('post', `/courses/${await divided()}/publish`);
    expect(Course.parse(res.body)).toMatchObject({ published: true, moduleCounts: { items: 2 } });
  });
});
