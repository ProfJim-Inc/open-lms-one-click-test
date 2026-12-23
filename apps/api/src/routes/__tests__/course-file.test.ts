import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse, seedCourseFile, VIDEO_CONTENT } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

const ADDRESS = 'https://media.example.test/intro.mp4';

let w: World;
let author: Actor;
let courseId: string;
let videoId: string;

beforeAll(async () => {
  w = await openWorld();
  author = await w.actor(['author']);
});
beforeEach(async () => {
  courseId = await seedCourse(w.db, w.org, { ...VIDEO_CONTENT, published: false });
  videoId = (await seedCourseFile(w.db, w.org, courseId)).id;
});
afterAll(() => w.close());

const change = (content: object, id = courseId) =>
  author.call('patch', `/courses/${id}`, { content });

describe('a course that plays an uploaded file', () => {
  it('describes the file wherever courses are read, never its place in storage', async () => {
    const file = {
      videoId,
      fileName: 'lesson.mp4',
      contentType: 'video/mp4',
      durationSeconds: 600,
    };
    const one = await author.call('get', `/courses/${courseId}`);
    expect(one.body).toMatchObject({ content: { url: null, file, durationSeconds: 600 } });
    const { items } = (await author.call('get', '/courses?limit=100')).body as {
      items: { id: string }[];
    };
    expect(items.find((item) => item.id === courseId)).toEqual(one.body);
    expect(JSON.stringify(one.body)).not.toContain('storageKey');
  });

  it('describes the file under its category too', async () => {
    await author.call('patch', `/courses/${courseId}`, { category: 'Uploaded' });
    const one = await author.call('get', `/courses/${courseId}`);
    const { items } = (await author.call('get', '/course-categories')).body as {
      items: { category: string | null; courses: unknown[] }[];
    };
    expect(items.find(({ category }) => category === 'Uploaded')?.courses).toEqual([one.body]);
    await author.call('patch', `/courses/${courseId}`, { category: '' });
  });

  it('shows the file where its modules are read, and cannot be divided into modules', async () => {
    const path = `/courses/${courseId}/modules`;
    const one = await author.call('get', `/courses/${courseId}`);
    const read = await author.call('get', path);
    expect(read.status).toBe(200);
    const { content } = one.body as { content: object };
    expect(read.body).toMatchObject({ canChange: false, modules: [{ items: [{ content }] }] });
    const divided = await author.call('put', path, { revision: 0, modules: [] });
    expect(divided.status).toBe(409);
    expect((await author.call('get', `/courses/${courseId}`)).body).toEqual(one.body);
  });

  it('keeps the file when only the share to watch changes', async () => {
    const res = await change({ kind: 'video', completionPercent: 50 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      content: { url: null, file: { videoId }, durationSeconds: 600, completionPercent: 50 },
    });
  });

  it('does not take a length for the file from the caller', async () => {
    expect((await change({ kind: 'video', durationSeconds: 5 })).status).toBe(400);
  });

  it('gives the file up for an address', async () => {
    const res = await change({ kind: 'video', url: ADDRESS, durationSeconds: 60 });
    expect(res.body).toMatchObject({ content: { url: ADDRESS, file: null, durationSeconds: 60 } });
  });

  it('is a conflict to keep a file that is not there', async () => {
    const other = await seedCourse(w.db, w.org, { ...VIDEO_CONTENT, published: false });
    const content = { kind: 'video', completionPercent: 50 };
    expect((await change(content, other)).status).toBe(409);
    expect((await author.call('post', '/courses', { title: 'New', content })).status).toBe(409);
  });
});
