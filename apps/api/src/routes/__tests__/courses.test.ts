import { createServer } from 'node:http';
import { type AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  Course,
  CourseCategoryList,
  CourseList,
  ErrorBody,
  MAX_VIDEO_SECONDS,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import {
  seedCourse,
  seedEnrolment,
  seedOrganisation,
  stored as rows,
  VIDEO_CONTENT,
} from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

const LINK = { kind: 'link', url: 'https://example.test/page' };
const VIDEO = { kind: 'video', url: 'https://example.test/v.mp4', durationSeconds: 600 };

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

const stored = (id: string) => rows.course(w.db, id);

describe('the category of a course', () => {
  it('is kept, listed with its courses, filtered by and taken away', async () => {
    const body = { title: 'Objections', category: ' Field sales ' };
    const made = Course.parse((await author.call('post', '/courses', body)).body);
    expect(made.category).toBe('Field sales');

    const all = CourseCategoryList.parse((await author.call('get', '/course-categories')).body);
    const section = all.items.find(({ category }) => category === 'Field sales');
    expect(section).toMatchObject({ count: 1, courses: [{ id: made.id }] });

    const listed = await author.call('get', '/courses?category=field%20sales');
    expect(CourseList.parse(listed.body).items.map(({ id }) => id)).toEqual([made.id]);

    const cleared = await author.call('patch', `/courses/${made.id}`, { category: '' });
    expect(Course.parse(cleared.body).category).toBeNull();
  });

  it('is refused when it is too long, and hidden from people who do not manage courses', async () => {
    const long = await author.call('post', '/courses', { title: 'T', category: 'x'.repeat(61) });
    expect(long.status).toBe(400);
    const learner = await w.actor(['learner']);
    expect((await learner.call('get', '/course-categories')).status).toBe(403);
  });
});

describe('POST /courses', () => {
  it('creates an unpublished course in the caller’s organisation', async () => {
    const res = await author.call('post', '/courses', { title: 'Safety', content: LINK });

    expect(res.status).toBe(201);
    expect(Course.parse(res.body)).toMatchObject({
      title: 'Safety',
      description: null,
      published: false,
      content: { ...LINK, completionRule: 'on_confirm' },
    });
    expect((await stored(res.body.id)).organisationId).toBe(w.org);
  });

  it('creates a video that completes at 90 percent unless told otherwise', async () => {
    const res = await author.call('post', '/courses', { title: 'Film', content: VIDEO });
    expect(res.body.content).toEqual({ ...VIDEO, file: null, completionPercent: 90 });
  });

  it('stores a video as long as the shapes allow, and refuses one second more', async () => {
    const longest = { ...VIDEO, durationSeconds: MAX_VIDEO_SECONDS };
    const tooLong = { ...VIDEO, durationSeconds: MAX_VIDEO_SECONDS + 1 };

    const created = await author.call('post', '/courses', { title: 'Day', content: longest });
    const refused = await author.call('post', '/courses', { title: 'Day', content: tooLong });

    expect(created.status).toBe(201);
    expect((await stored(Course.parse(created.body).id)).durationSeconds).toBe(MAX_VIDEO_SECONDS);
    expect(refused.status).toBe(400);
  });

  it('creates a course with no content yet', async () => {
    const res = await author.call('post', '/courses', { title: 'Later' });
    expect(res.status).toBe(201);
    expect(res.body.content).toBeNull();
  });

  it.each([
    ['a script address', { kind: 'link', url: 'javascript:alert(1)' }],
    ['inline data', { kind: 'link', url: 'data:text/html,hi' }],
    ['a file address', { kind: 'video', url: 'file:///etc/passwd' }],
    ['an address with a name and password', { kind: 'link', url: 'https://a:b@example.test/' }],
    [
      'an address over the limit',
      { kind: 'link', url: `https://example.test/${'a'.repeat(2048)}` },
    ],
  ])('refuses %s, and stores nothing', async (_, content) => {
    const title = `Refused ${crypto.randomUUID()}`;
    const res = await author.call('post', '/courses', { title, content });

    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('validation_failed');
    expect(await rows.coursesTitled(w.db, title)).toEqual([]);
  });

  it('never requests the address it is given', async () => {
    let connections = 0;
    const listener = createServer().on('connection', () => {
      connections += 1;
    });
    await new Promise<void>((resolve) => {
      listener.listen(0, '127.0.0.1', resolve);
    });
    const { port } = listener.address() as AddressInfo;
    const content = { kind: 'video', url: `http://127.0.0.1:${port}/v.mp4`, durationSeconds: 5 };

    const created = await author.call('post', '/courses', { title: 'Unfetched', content });
    const published = await author.call('post', `/courses/${created.body.id}/publish`);
    const read = await author.call('get', `/courses/${created.body.id}`);
    // Long enough for a request the server started without waiting for it.
    await new Promise((resolve) => setTimeout(resolve, 100));
    await new Promise((resolve) => listener.close(resolve));

    expect([created.status, published.status, read.status]).toEqual([201, 200, 200]);
    expect(connections).toBe(0);
  });

  it('ignores an organisation in the body by refusing the request', async () => {
    const res = await author.call('post', '/courses', { title: 'T', organisationId: w.otherOrg });
    expect(res.status).toBe(400);
  });
});

describe('GET /courses/:courseId', () => {
  it('answers the course', async () => {
    const id = await seedCourse(w.db, w.org, { title: 'Read me' });
    const res = await author.call('get', `/courses/${id}`);
    expect(res.status).toBe(200);
    expect(Course.parse(res.body)).toMatchObject({ id, title: 'Read me', published: true });
  });

  it('answers 404 for a course of another organisation', async () => {
    const id = await seedCourse(w.db, w.otherOrg);
    const res = await author.call('get', `/courses/${id}`);
    expect(res.status).toBe(404);
    expect(codeOf(res)).toBe('not_found');
  });

  it('answers 400 for an id that is not an id', async () => {
    expect((await author.call('get', '/courses/nope')).status).toBe(400);
  });
});

describe('GET /courses', () => {
  let lister: Actor;
  let listOrg: string;

  beforeAll(async () => {
    listOrg = await seedOrganisation(w.db);
    lister = await w.actor(['author'], listOrg);
    for (const title of ['Delta', 'alpha', 'Charlie', 'bravo']) {
      await seedCourse(w.db, listOrg, { title });
    }
    await seedCourse(w.db, listOrg, { title: 'Echo film', ...VIDEO_CONTENT, published: false });
  });

  const titles = (res: { body: unknown }) => CourseList.parse(res.body).items.map((c) => c.title);

  it('lists the organisation’s courses by title, and no other organisation’s', async () => {
    await seedCourse(w.db, w.org, { title: 'Not theirs' });
    const res = await lister.call('get', '/courses');
    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(['alpha', 'bravo', 'Charlie', 'Delta', 'Echo film']);
    expect(res.body.nextCursor).toBeNull();
  });

  it('pages with the cursor it hands out', async () => {
    const first = await lister.call('get', '/courses?limit=2');
    const second = await lister.call('get', `/courses?limit=2&cursor=${first.body.nextCursor}`);
    const third = await lister.call('get', `/courses?limit=2&cursor=${second.body.nextCursor}`);
    expect([titles(first), titles(second), titles(third)]).toEqual([
      ['alpha', 'bravo'],
      ['Charlie', 'Delta'],
      ['Echo film'],
    ]);
    expect(third.body.nextCursor).toBeNull();
  });

  it('searches by title, and filters by published and kind', async () => {
    expect(titles(await lister.call('get', '/courses?search=CHAR'))).toEqual(['Charlie']);
    expect(titles(await lister.call('get', '/courses?published=false'))).toEqual(['Echo film']);
    expect(titles(await lister.call('get', '/courses?kind=video'))).toEqual(['Echo film']);
  });

  it.each([
    ['a page size over 100', '/courses?limit=101'],
    ['a cursor that is not one', '/courses?cursor=not-a-cursor'],
    [
      'a cursor made for another list',
      `/courses?cursor=${Buffer.from('{"at":"x","id":"y"}').toString('base64url')}`,
    ],
    ['a kind outside the list', '/courses?kind=game'],
  ])('answers 400 for %s', async (_, path) => {
    const res = await lister.call('get', path);
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('validation_failed');
  });

  it('cannot be made to read another organisation with a cursor', async () => {
    const theirs = await seedCourse(w.db, w.org, { title: 'aaa first of the other' });
    const forged = Buffer.from(JSON.stringify({ title: '', id: theirs })).toString('base64url');
    const res = await lister.call('get', `/courses?cursor=${forged}`);
    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(['alpha', 'bravo', 'Charlie', 'Delta', 'Echo film']);
  });
});

describe('PATCH /courses/:courseId', () => {
  it('changes what it is given and keeps the rest', async () => {
    const id = await seedCourse(w.db, w.org, { title: 'Old', description: 'Kept' });
    const res = await author.call('patch', `/courses/${id}`, { title: 'New' });
    expect(res.status).toBe(200);
    expect(Course.parse(res.body)).toMatchObject({ title: 'New', description: 'Kept' });
  });

  it('answers 404 for a course of another organisation, and leaves it', async () => {
    const id = await seedCourse(w.db, w.otherOrg, { title: 'Theirs' });
    const res = await author.call('patch', `/courses/${id}`, { title: 'Mine' });
    expect(res.status).toBe(404);
    expect((await stored(id)).title).toBe('Theirs');
  });

  it('refuses another kind once someone has started the course', async () => {
    const enrolment = await seedEnrolment(w.db, w.org);
    await w.db.insert(schema.attempts).values({ organisationId: w.org, enrolmentId: enrolment.id });
    const res = await author.call('patch', `/courses/${enrolment.courseId}`, { content: VIDEO });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('conflict');
    expect((await stored(enrolment.courseId)).kind).toBe('link');
  });

  it('refuses to leave a published video without its length', async () => {
    const id = await seedCourse(w.db, w.org, VIDEO_CONTENT);
    const content = { kind: 'video', url: VIDEO.url };
    const res = await author.call('patch', `/courses/${id}`, { content });
    expect(res.status).toBe(409);
    expect((await stored(id)).durationSeconds).toBe(600);
  });

  it('refuses a script address, and leaves the course', async () => {
    const id = await seedCourse(w.db, w.org);
    const content = { kind: 'link', url: 'javascript:alert(1)' };
    const res = await author.call('patch', `/courses/${id}`, { content });
    expect(res.status).toBe(400);
    expect((await stored(id)).contentUrl).toBe('https://example.test/page');
  });
});

describe('POST /courses/:courseId/publish and /unpublish', () => {
  it('publishes a course that has content', async () => {
    const id = await seedCourse(w.db, w.org, { published: false });
    const res = await author.call('post', `/courses/${id}/publish`);
    expect(res.status).toBe(200);
    expect(Course.parse(res.body).published).toBe(true);
  });

  it.each([
    ['a course with no content', { kind: null, contentUrl: null, completionRule: null }],
    ['a video with no length', { ...VIDEO_CONTENT, durationSeconds: null }],
  ])('refuses to publish %s', async (_, content) => {
    const id = await seedCourse(w.db, w.org, { ...content, published: false });
    const res = await author.call('post', `/courses/${id}/publish`);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('conflict');
    expect((await stored(id)).published).toBe(false);
  });

  it('unpublishes', async () => {
    const id = await seedCourse(w.db, w.org);
    const res = await author.call('post', `/courses/${id}/unpublish`);
    expect(res.status).toBe(200);
    expect(res.body.published).toBe(false);
  });

  it.each(['publish', 'unpublish'])(
    'answers 404 to %s for a course of another organisation, and leaves it',
    async (action) => {
      const id = await seedCourse(w.db, w.otherOrg, { published: action === 'unpublish' });
      const res = await author.call('post', `/courses/${id}/${action}`);
      expect(res.status).toBe(404);
      expect((await stored(id)).published).toBe(action === 'unpublish');
    },
  );
});

describe('DELETE /courses/:courseId', () => {
  it('deletes a course nobody is enrolled in', async () => {
    const id = await seedCourse(w.db, w.org);
    const res = await author.call('delete', `/courses/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id });
    expect(await stored(id)).toBeUndefined();
  });

  it('refuses while anyone is enrolled, and keeps the course', async () => {
    const { courseId } = await seedEnrolment(w.db, w.org);
    const res = await author.call('delete', `/courses/${courseId}`);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('conflict');
    expect(await stored(courseId)).toBeDefined();
  });

  it('answers 404 for a course of another organisation, and keeps it', async () => {
    const id = await seedCourse(w.db, w.otherOrg);
    const res = await author.call('delete', `/courses/${id}`);
    expect(res.status).toBe(404);
    expect(await stored(id)).toBeDefined();
  });
});
