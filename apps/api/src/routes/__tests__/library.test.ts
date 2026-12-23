import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditEventsPage, ErrorBody, LibraryItem, LibraryList } from '@open-lms/contracts';
import { seedCourse, seedItem, seedLibraryItem, seedModule } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const PICTURE = 'https://images.example.test/a.webp';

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
const add = (body: object) => author.call('post', '/library-items', body);
const list = async (query = '') =>
  LibraryList.parse((await author.call('get', `/library-items${query}`)).body);

const LINK = { kind: 'link', url: 'https://example.test/guide', completionRule: 'on_confirm' };
const VIDEO = {
  kind: 'video',
  url: 'https://example.test/talk.mp4',
  durationSeconds: null,
  completionPercent: 90,
};
const COACH = { kind: 'coach', url: 'https://coach.example.test/', targetId: 'coach-7' };

describe('who may use the library', () => {
  const ROUTES = [
    ['get', '/library-items'],
    ['post', '/library-items'],
    ['patch', `/library-items/${ID}`],
    ['post', `/library-items/${ID}/archive`],
    ['post', `/library-items/${ID}/restore`],
  ] as const;

  it.each(ROUTES)('%s %s asks to sign in, and is closed to learners', async (method, path) => {
    expect((await request(w.server)[method](path)).status).toBe(401);
    const learner = await w.actor();
    const manager = await w.actor(['manager']);
    expect((await learner.call(method, path)).status).toBe(403);
    expect((await manager.call(method, path)).status).toBe(403);
  });
});

describe('POST /library-items', () => {
  it.each([
    ['a web page', LINK],
    ['a video', VIDEO],
    ['a coach', COACH],
    ['a roleplay', { ...COACH, kind: 'roleplay' }],
  ])('adds %s, and the list then has it', async (_, content) => {
    const title = `Item ${crypto.randomUUID()}`;
    const res = await add({ title, content, thumbnailUrl: PICTURE });

    expect(res.status).toBe(201);
    const item = LibraryItem.parse(res.body);
    expect(item).toMatchObject({ title, content, description: null, thumbnailUrl: PICTURE });
    expect(item).toMatchObject({ usedInCourses: 0, archivedAt: null });
    expect((await list(`?search=${title}`)).items).toEqual([item]);
  });

  it('keeps an empty description as none', async () => {
    const res = await add({ title: 'Plain', content: LINK, description: '  ' });
    expect(LibraryItem.parse(res.body).description).toBeNull();
  });

  it.each([
    ['a package', { title: 'P', content: { kind: 'scorm' } }],
    ['a script address', { title: 'S', content: { ...LINK, url: 'javascript:alert(1)' } }],
    ['no title', { content: LINK }],
  ])('refuses %s', async (_, body) => {
    const res = await add(body);
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('validation_failed');
  });
});

describe('GET /library-items', () => {
  it('pages with the cursor it hands out, filters by kind and says the total', async () => {
    const titled = (n: number) => ({ title: `Paged ${n}` });
    for (const n of [1, 2, 3]) {
      await add({ ...titled(n), content: n === 2 ? VIDEO : LINK });
    }
    const first = await list('?search=paged&limit=2');
    const second = await list(`?search=paged&limit=2&cursor=${first.nextCursor}`);

    expect(first.items.map((item) => item.title)).toEqual(['Paged 3', 'Paged 2']);
    expect(second.items.map((item) => item.title)).toEqual(['Paged 1']);
    expect([first.total, second.nextCursor]).toEqual([3, null]);
    expect((await list('?search=paged&kind=video')).total).toBe(1);
  });

  it('leaves out what a course cannot hold yet, when asked for a course', async () => {
    for (const [title, content] of Object.entries({ page: LINK, film: VIDEO, coach: COACH })) {
      await add({ title: `Fits ${title}`, content });
    }
    const titles = async (query: string) =>
      (await list(`?search=fits&${query}`)).items.map((item: { title: string }) => item.title);
    expect(await titles('forCourse=true')).toEqual(['Fits film', 'Fits page']);
    expect(await titles('forCourse=true&kind=video')).toEqual(['Fits film']);
    expect(await titles('forCourse=true&kind=coach')).toEqual([]);
    expect(await titles('forCourse=false')).toHaveLength(3);
  });

  it.each(['?cursor=AAAA', '?kind=scorm', '?archived=maybe', '?forCourse=1'])(
    'refuses %s',
    async (query) => {
      const res = await author.call('get', `/library-items${query}`);
      expect(res.status).toBe(400);
    },
  );

  it('says in how many courses an item is', async () => {
    const libraryItemId = await seedLibraryItem(w.db, w.org, { title: 'Taken up' });
    const none = { published: false, kind: null, contentUrl: null, completionRule: null };
    const courseId = await seedCourse(w.db, w.org, none);
    const module = await seedModule(w.db, { organisationId: w.org, courseId });
    await seedItem(w.db, module, 0, { libraryItemId });
    expect((await list('?search=taken')).items[0].usedInCourses).toBe(1);
  });
});

describe('changing, archiving and restoring', () => {
  it('answers the item after each, and the audit log says who did what', async () => {
    const { id } = LibraryItem.parse((await add({ title: 'Draft', content: LINK })).body);
    const path = `/library-items/${id}`;

    const changed = await author.call('patch', path, { title: 'Final', content: VIDEO });
    const archived = await author.call('post', `${path}/archive`);
    expect(LibraryItem.parse(changed.body)).toMatchObject({ title: 'Final', content: VIDEO });
    expect(LibraryItem.parse(archived.body).archivedAt).not.toBeNull();
    expect((await list('?search=final')).items).toEqual([]);
    expect((await list('?search=final&archived=true')).total).toBe(1);

    const restored = await author.call('post', `${path}/restore`);
    expect(LibraryItem.parse(restored.body).archivedAt).toBeNull();

    const admin = await w.actor(['admin']);
    const log = await admin.call('get', `/audit-events?subjectType=library_item&subjectId=${id}`);
    const events = AuditEventsPage.parse(log.body).items;
    expect(events.map((event) => [event.action, event.details])).toEqual([
      ['library_item.restored', {}],
      ['library_item.archived', {}],
      ['library_item.updated', { changed: ['title', 'content'] }],
      ['library_item.created', {}],
    ]);
    expect(events[0].subject).toMatchObject({ name: 'Final', status: 'active' });
    expect(events[0].actor?.id).toBe(author.id);
  });

  it('does not find an item of another organisation', async () => {
    const theirs = await seedLibraryItem(w.db, w.otherOrg);
    for (const [method, path, body] of [
      ['patch', '', { title: 'Mine' }],
      ['post', '/archive', undefined],
      ['post', '/restore', undefined],
    ] as const) {
      const res = await author.call(method, `/library-items/${theirs}${path}`, body);
      expect([res.status, codeOf(res)]).toEqual([404, 'not_found']);
    }
  });

  it('refuses a change with nothing in it', async () => {
    expect((await author.call('patch', `/library-items/${ID}`, {})).status).toBe(400);
  });
});
