import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CourseModules,
  ErrorBody,
  MAX_MODULE_ITEMS,
  UploadedCmi5Item,
  UploadedScormItem,
} from '@open-lms/contracts';
import { cmi5Zip } from '../../cmi5/__tests__/cmi5-world.js';
import {
  openPlayerWorld,
  packageZip,
  type PlayerWorld,
} from '../../scorm/__tests__/player-world.js';

const LINK = { kind: 'link', url: 'https://example.test/page' };
const NOWHERE = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';

let w: PlayerWorld;
beforeAll(async () => {
  w = await openPlayerWorld();
});
afterAll(() => w.close());

const codeOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error.code;
const keysOf = (courseId: string) =>
  [...w.store.objects.keys()].filter((key) => key.includes(courseId));
const add = (courseId: string, moduleId: string, zip = packageZip(), as = w.author) =>
  as.upload(`/courses/${courseId}/modules/${moduleId}/scorm-package`, zip, undefined, 'post');
const replace = (courseId: string, itemId: string, zip = packageZip()) =>
  w.author.upload(`/courses/${courseId}/items/${itemId}/scorm-package`, zip);

async function newCourse(content?: object): Promise<string> {
  const res = await w.author.call('post', '/courses', { title: 'Safety', content });
  return (res.body as { id: string }).id;
}

async function divided() {
  const courseId = await newCourse();
  const items = [{ title: 'Page', content: LINK }];
  const modules = [{ title: 'Practice', items }];
  const res = await w.author.call('put', `/courses/${courseId}/modules`, { revision: 0, modules });
  const [module] = CourseModules.parse(res.body).modules;
  return { courseId, moduleId: module.id, itemId: module.items[0].id };
}

describe('a package sent to a module', () => {
  it('becomes its last item, and the answer holds the whole course', async () => {
    const { courseId, moduleId, itemId } = await divided();
    const res = await add(courseId, moduleId.toUpperCase());

    expect(res.status).toBe(201);
    const uploaded = UploadedScormItem.parse(res.body);
    expect(uploaded.package).toMatchObject({ courseId, version: 1, title: 'Fire safety basics' });
    expect(uploaded.course).toMatchObject({ courseId, revision: 2 });
    expect(uploaded.course.modules[0].items).toMatchObject([
      { id: itemId },
      { id: uploaded.itemId, title: 'Fire safety basics', content: { kind: 'scorm' } },
    ]);
    const now = await w.author.call('get', `/courses/${courseId}/modules`);
    expect(now.body).toEqual(uploaded.course);
    expect(w.logLines()).toContainEqual(
      expect.objectContaining({ msg: 'scorm package added', courseId, itemId: uploaded.itemId }),
    );
  });

  it('needs the course to be saved with modules first', async () => {
    const courseId = await newCourse(LINK);
    const res = await add(courseId, courseId);
    expect([res.status, codeOf(res)]).toEqual([409, 'conflict']);
    expect(keysOf(courseId)).toEqual([]);
  });
});

describe('a package sent to an item', () => {
  it('replaces what the item was', async () => {
    const { courseId, itemId } = await divided();
    const uploaded = UploadedScormItem.parse((await replace(courseId, itemId)).body);
    expect(uploaded.itemId).toBe(itemId);
    expect(uploaded.course.modules[0].items).toMatchObject([
      { id: itemId, title: 'Page', content: { kind: 'scorm' } },
    ]);
  });

  it('works for the only item of a course that was never divided', async () => {
    const courseId = await newCourse(LINK);
    const uploaded = UploadedScormItem.parse((await replace(courseId, courseId)).body);
    expect(uploaded).toMatchObject({
      itemId: courseId,
      course: { revision: 1, modules: [{ id: courseId, items: [{ content: { kind: 'scorm' } }] }] },
    });
  });

  it.each([
    ['its item', (courseId: string) => replace(courseId, courseId)],
    ['the course', (id: string) => w.author.upload(`/courses/${id}/scorm-package`, packageZip())],
  ])('sent to %s is not overwritten by a save from before it', async (_, upload) => {
    const courseId = await newCourse(LINK);
    const path = `/courses/${courseId}/modules`;
    const { revision } = CourseModules.parse((await w.author.call('get', path)).body);
    expect((await upload(courseId)).status).toBe(201);

    const items = [{ id: courseId, title: 'Page', content: LINK }];
    const old = await w.author.call('put', path, { revision, modules: [{ title: 'One', items }] });

    expect([old.status, codeOf(old)]).toEqual([409, 'modules_changed']);
    const now = CourseModules.parse((await w.author.call('get', path)).body);
    expect(now.modules[0].items).toMatchObject([{ content: { kind: 'scorm' } }]);
  });
});

describe('a package for a module or a course that is full', () => {
  it('says which of the two has no room, and keeps none of its files', async () => {
    const courseId = await newCourse();
    const items = Array.from({ length: MAX_MODULE_ITEMS }, (_, at) => ({
      title: `Page ${at + 1}`,
      content: LINK,
    }));
    const save = (revision: number, modules: object[]) =>
      w.author.call('put', `/courses/${courseId}/modules`, { revision, modules });
    const one = CourseModules.parse((await save(0, [{ title: 'One', items }])).body);
    const inModule = await add(courseId, one.modules[0].id);
    expect([inModule.status, codeOf(inModule)]).toEqual([409, 'module_full']);

    const first = one.modules[0];
    const kept = first.items.map(({ id, title }) => ({ id, title }));
    const all = [
      { id: first.id, title: 'One', items: kept },
      { title: 'Two', items },
      { title: 'Three', items: [] },
    ];
    const three = CourseModules.parse((await save(1, all)).body);
    const inCourse = await add(courseId, three.modules[2].id);
    expect([inCourse.status, codeOf(inCourse)]).toEqual([409, 'course_full']);
    expect(keysOf(courseId)).toEqual([]);
  });
});

describe('a package with nowhere to go', () => {
  it('is answered 404, and none of its files are kept', async () => {
    const { courseId, moduleId } = await divided();
    const elsewhere = await w.actor(['author'], w.otherOrg);
    const answers = [
      await add(courseId, NOWHERE),
      await replace(courseId, NOWHERE),
      await add(NOWHERE, moduleId),
      await add(courseId, moduleId, packageZip(), elsewhere),
    ];
    expect(answers.map((res) => [res.status, codeOf(res)])).toEqual(
      answers.map(() => [404, 'not_found']),
    );
    expect(keysOf(courseId)).toEqual([]);
  });

  it('is refused at the course itself, once it has modules', async () => {
    const { courseId } = await divided();
    const res = await w.author.upload(`/courses/${courseId}/scorm-package`, packageZip());
    expect([res.status, codeOf(res)]).toEqual([409, 'conflict']);
    expect(keysOf(courseId)).toEqual([]);
  });
});

describe('a cmi5 package', () => {
  it('has the same two ways in', async () => {
    const { courseId, moduleId, itemId } = await divided();
    const base = `/courses/${courseId}`;
    const zip = cmi5Zip();
    const added = await w.author.upload(
      `${base}/modules/${moduleId}/cmi5-package`,
      zip,
      undefined,
      'post',
    );
    const replaced = await w.author.upload(`${base}/items/${itemId}/cmi5-package`, zip);
    expect(UploadedCmi5Item.parse(added.body).course.modules[0].items).toHaveLength(2);
    expect(UploadedCmi5Item.parse(replaced.body).itemId).toBe(itemId);
  });
});
