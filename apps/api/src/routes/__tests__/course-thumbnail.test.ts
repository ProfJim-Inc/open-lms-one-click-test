import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Course, CourseList, ErrorBody } from '@open-lms/contracts';
import { seedCourse, stored as rows } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

const PICTURE = 'https://images.example.test/safety.webp';
const OTHER_PICTURE = 'https://images.example.test/other.webp';

let w: World;
let author: Actor;

beforeAll(async () => {
  w = await openWorld();
  author = await w.actor(['author']);
});

afterAll(async () => {
  await w.close();
});

const thumbnailOf = async (id: string) => (await rows.course(w.db, id)).thumbnailUrl;
const pictured = (title = 'Pictured') => seedCourse(w.db, w.org, { title, thumbnailUrl: PICTURE });

describe('POST /courses with a thumbnail', () => {
  it('stores the address and answers it', async () => {
    const res = await author.call('post', '/courses', { title: 'New', thumbnailUrl: PICTURE });

    expect(res.status).toBe(201);
    expect(Course.parse(res.body).thumbnailUrl).toBe(PICTURE);
    expect(await thumbnailOf(res.body.id)).toBe(PICTURE);
  });

  it('answers a course made without one as having none', async () => {
    const res = await author.call('post', '/courses', { title: 'Plain' });
    expect(Course.parse(res.body).thumbnailUrl).toBeNull();
  });

  it.each([
    ['a script address', 'javascript:alert(1)'],
    ['inline data', 'data:image/png;base64,AAAA'],
    ['an address with a name and password', 'https://a:b@images.example.test/a.png'],
  ])('refuses %s, and stores nothing', async (_, thumbnailUrl) => {
    const title = `Refused ${crypto.randomUUID()}`;
    const res = await author.call('post', '/courses', { title, thumbnailUrl });

    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.code).toBe('validation_failed');
    expect(await rows.coursesTitled(w.db, title)).toEqual([]);
  });
});

describe('reading a course that has a thumbnail', () => {
  it('answers it for the course alone', async () => {
    const res = await author.call('get', `/courses/${await pictured()}`);
    expect(Course.parse(res.body).thumbnailUrl).toBe(PICTURE);
  });

  it('answers it in the list, next to courses that have none', async () => {
    const withOne = await pictured('Listed with');
    const without = await seedCourse(w.db, w.org, { title: 'Listed without' });

    const res = await author.call('get', '/courses?search=Listed');

    const listed = CourseList.parse(res.body).items.map((c) => [c.id, c.thumbnailUrl]);
    expect(listed).toEqual([
      [withOne, PICTURE],
      [without, null],
    ]);
  });
});

describe('PATCH /courses/:courseId with a thumbnail', () => {
  it('sets it and leaves the rest of the course as it was', async () => {
    const id = await seedCourse(w.db, w.org, { title: 'Kept', description: 'About' });
    const before = Course.parse((await author.call('get', `/courses/${id}`)).body);

    const res = await author.call('patch', `/courses/${id}`, { thumbnailUrl: PICTURE });

    expect(res.status).toBe(200);
    const { updatedAt: _then, ...same } = before;
    expect(Course.parse(res.body)).toMatchObject({ ...same, thumbnailUrl: PICTURE });
  });

  it('replaces the one it had', async () => {
    const id = await pictured();
    await author.call('patch', `/courses/${id}`, { thumbnailUrl: OTHER_PICTURE });
    expect(await thumbnailOf(id)).toBe(OTHER_PICTURE);
  });

  it('takes it away when set to nothing', async () => {
    const id = await pictured();
    const res = await author.call('patch', `/courses/${id}`, { thumbnailUrl: null });
    expect(Course.parse(res.body).thumbnailUrl).toBeNull();
    expect(await thumbnailOf(id)).toBeNull();
  });

  it('keeps it when the change does not mention it', async () => {
    const id = await pictured();
    const res = await author.call('patch', `/courses/${id}`, { title: 'Renamed' });
    expect(Course.parse(res.body)).toMatchObject({ title: 'Renamed', thumbnailUrl: PICTURE });
  });

  it('refuses an address a browser should not open, and keeps the old one', async () => {
    const id = await pictured();
    const res = await author.call('patch', `/courses/${id}`, {
      thumbnailUrl: 'file:///etc/passwd',
    });
    expect(res.status).toBe(400);
    expect(await thumbnailOf(id)).toBe(PICTURE);
  });
});

describe('who may set a thumbnail', () => {
  it('is whoever may change the course: someone who only reads progress is refused', async () => {
    const reader = await w.actor(['manager']);
    const id = await seedCourse(w.db, w.org);

    const res = await reader.call('patch', `/courses/${id}`, { thumbnailUrl: PICTURE });

    expect(res.status).toBe(403);
    expect(await thumbnailOf(id)).toBeNull();
  });

  it('is nobody from another organisation', async () => {
    const id = await seedCourse(w.db, w.otherOrg);
    const res = await author.call('patch', `/courses/${id}`, { thumbnailUrl: PICTURE });
    expect(res.status).toBe(404);
    expect(await thumbnailOf(id)).toBeNull();
  });
});

describe('what is logged about a thumbnail', () => {
  const linesAbout = (courseId: string) =>
    w
      .logLines()
      .filter((line) => line.msg === 'course thumbnail changed' && line.courseId === courseId);

  it('says which course and whether it has one now, never the address', async () => {
    const id = await seedCourse(w.db, w.org);

    await author.call('patch', `/courses/${id}`, { thumbnailUrl: PICTURE });
    await author.call('patch', `/courses/${id}`, { thumbnailUrl: null });

    expect(linesAbout(id).map((line) => line.set)).toEqual([true, false]);
    expect(JSON.stringify(w.logLines())).not.toContain(PICTURE);
  });

  it('says nothing when a change leaves the thumbnail alone', async () => {
    const id = await pictured();
    await author.call('patch', `/courses/${id}`, { title: 'Renamed quietly' });
    expect(linesAbout(id)).toEqual([]);
  });

  it('says a new course was given one', async () => {
    const res = await author.call('post', '/courses', { title: 'Logged', thumbnailUrl: PICTURE });
    expect(linesAbout(res.body.id).map((line) => line.set)).toEqual([true]);
  });
});
