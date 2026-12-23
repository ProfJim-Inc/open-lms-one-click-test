import { get as httpGet, type IncomingMessage, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { LaunchResponse } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { deactivate, seedCourse, seedCourseFile, VIDEO_CONTENT } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';
import { memoryMediaStore } from '../../storage/memory-multipart.js';
import { STRETCH_BYTES } from '../../videos/range.js';

const { courses, enrolments, videos } = schema;
const FILE = Buffer.alloc(2 * STRETCH_BYTES + 1000, 'video-bytes-');

const store = memoryMediaStore();
let w: World;
let admin: Actor;

beforeAll(async () => {
  w = await openWorld({ media: store });
  admin = await w.actor(['admin']);
});
afterEach(() => void vi.restoreAllMocks());
afterAll(() => w.close());

interface Watching {
  learner: Actor;
  courseId: string;
  launch: LaunchResponse;
  url: string;
}

async function watching(): Promise<Watching> {
  const courseId = await seedCourse(w.db, w.org, { ...VIDEO_CONTENT, published: false });
  const video = await seedCourseFile(w.db, w.org, courseId);
  await w.db.update(videos).set({ byteSize: FILE.length }).where(eq(videos.id, video.id));
  await w.db.update(courses).set({ published: true }).where(eq(courses.id, courseId));
  const contentType = 'application/octet-stream';
  await store.put(video.storageKey, Readable.from([FILE]), { length: FILE.length, contentType });
  const learner = await w.actor(['learner']);
  await admin.call('put', `/courses/${courseId}/enrolments/${learner.id}`);
  const res = await learner.call('post', `/me/courses/${courseId}/launch`);
  const launch = LaunchResponse.parse(res.body);
  return { learner, courseId, launch, url: launch.playback?.url ?? 'none' };
}

const load = (url: string, range?: string) => {
  const sent = request(w.server).get(url).buffer(true);
  return range ? sent.set('range', range) : sent;
};
const codeOf = (res: { body: unknown }) => (res.body as { error?: { code: string } }).error?.code;

describe('launching a course that plays an uploaded file', () => {
  it('gives an address for it that runs out, and none for a video at an address', async () => {
    const { launch } = await watching();
    expect(launch.content).toMatchObject({ kind: 'video', url: null, durationSeconds: 600 });
    expect(launch.playback).toMatchObject({ contentType: 'video/mp4' });
    expect(launch.playback?.url).toMatch(/^\/media\/videos\/[\w-]{43}$/);
    const lasts = Date.parse(launch.playback?.expiresAt ?? '') - Date.now();
    expect(lasts).toBeGreaterThan(29 * 60_000);
    expect(lasts).toBeLessThan(31 * 60_000);
    expect(launch.playback?.expiresInSeconds).toBe(30 * 60);
    const file = launch.content.kind === 'video' ? launch.content.file : null;
    expect(launch.playback?.videoId).toBe(file?.videoId);

    const elsewhere = await seedCourse(w.db, w.org, VIDEO_CONTENT);
    const learner = await w.actor(['learner']);
    await admin.call('put', `/courses/${elsewhere}/enrolments/${learner.id}`);
    const res = await learner.call('post', `/me/courses/${elsewhere}/launch`);
    expect(res.body).toMatchObject({ playback: null, content: { file: null } });
  });
});

describe('playing the file', () => {
  it('needs no sign-in, only the address, and answers the range asked for', async () => {
    const { url } = await watching();
    const res = await load(url, 'bytes=12-23');
    expect(res.status).toBe(206);
    expect((res.body as Buffer).toString()).toBe('video-bytes-');
    expect(res.headers).toMatchObject({
      'accept-ranges': 'bytes',
      'cache-control': 'no-store',
      'content-disposition': 'inline',
      'content-length': '12',
      'content-range': `bytes 12-23/${FILE.length}`,
      'content-type': 'video/mp4',
      // The player's page may be on another address than the API.
      'cross-origin-resource-policy': 'cross-origin',
      'x-content-type-options': 'nosniff',
    });
  });

  it('answers an open range in one go down to the last byte, read in stretches', async () => {
    const { url } = await watching();
    const reads = vi.spyOn(store, 'get');
    const res = await load(url, 'bytes=5-');
    expect(res.headers).toMatchObject({
      'content-length': String(FILE.length - 5),
      'content-range': `bytes 5-${FILE.length - 1}/${FILE.length}`,
    });
    expect((res.body as Buffer).equals(FILE.subarray(5))).toBe(true);
    const second = 5 + STRETCH_BYTES;
    expect(reads.mock.calls.map(([, range]) => range)).toEqual([
      { start: 5, end: second - 1 },
      { start: second, end: second + STRETCH_BYTES - 1 },
      { start: second + STRETCH_BYTES, end: FILE.length - 1 },
    ]);
  });

  it.each([['bytes=0-'], [undefined]])(
    'stops half way through an answer to %s once the learner is taken out',
    async (range) => {
      const { learner, courseId, url } = await watching();
      const { get } = store;
      const reads = vi.spyOn(store, 'get').mockImplementation(async (...asked) => {
        await admin.call('delete', `/courses/${courseId}/enrolments/${learner.id}`);
        return get(...asked);
      });
      await expect(load(url, range)).rejects.toThrow();
      expect(reads).toHaveBeenCalledTimes(1);
    },
  );

  it('answers without a range, past the end, and HEAD', async () => {
    const { url } = await watching();
    const whole = await load(url);
    expect([whole.status, (whole.body as Buffer).length]).toEqual([200, FILE.length]);
    const past = await load(url, `bytes=${FILE.length}-`);
    expect([past.status, past.headers['content-range']]).toEqual([416, `bytes */${FILE.length}`]);
    const { get } = store;
    store.get = () => Promise.reject(new Error('HEAD must not read the file'));
    const head = await request(w.server).head(url);
    store.get = get;
    expect([head.status, head.headers['content-length']]).toEqual([200, String(FILE.length)]);
  });

  it.each([
    'the enrolment is removed',
    'the person is deactivated',
    'the course is unpublished',
    'the course plays another file',
    'the token is made up',
  ])('stops at the next request once %s', async (what) => {
    const { learner, courseId, url } = await watching();
    expect((await load(url, 'bytes=0-1')).status).toBe(206);
    if (what === 'the enrolment is removed') {
      await admin.call('delete', `/courses/${courseId}/enrolments/${learner.id}`);
    } else if (what === 'the person is deactivated') {
      await deactivate(w.db, learner.id);
    } else if (what === 'the course is unpublished') {
      await admin.call('post', `/courses/${courseId}/unpublish`);
    } else if (what === 'the course plays another file') {
      await seedCourseFile(w.db, w.org, courseId);
    }
    const res = await load(what === 'the token is made up' ? `${url.slice(0, -2)}xx` : url);
    expect([res.status, codeOf(res)]).toEqual([403, 'playback_expired']);
  });

  it('never writes the token to the log', async () => {
    const { url } = await watching();
    await load(url, 'bytes=0-1');
    await load(`${url}x`);
    const written = JSON.stringify(w.logLines());
    expect(written).toContain('/media/videos/:token');
    expect(written).not.toContain(url.slice('/media/videos/'.length));
  });
});

describe('a new address', () => {
  const again = ({ learner, launch }: Watching, launchId = launch.launchId) =>
    learner.call('post', `/me/attempts/${launch.attempt.attemptId}/playback`, { launchId });

  it('is given to the open player, also after the course was completed', async () => {
    const watched = await watching();
    const res = await again(watched);
    expect(res.status).toBe(200);
    const { url } = res.body as { url: string };
    expect(url).not.toBe(watched.url);
    expect((await load(url, 'bytes=0-1')).status).toBe(206);
    await w.db
      .update(schema.attempts)
      .set({ completedAt: new Date(), progress: 1 })
      .where(eq(schema.attempts.id, watched.launch.attempt.attemptId));
    expect((await again(watched)).status).toBe(200);
  });

  it('says why it is refused', async () => {
    const watched = await watching();
    const other = await w.actor(['learner']);
    expect(codeOf(await again({ ...watched, learner: other }))).toBe('not_found');
    await watched.learner.call('post', `/me/courses/${watched.courseId}/launch`);
    expect(codeOf(await again(watched))).toBe('launch_superseded');
    await admin.call('delete', `/courses/${watched.courseId}/enrolments/${watched.learner.id}`);
    expect(codeOf(await again(watched))).toBe('not_enrolled');
  });
});

it('logs a file that storage stops sending half way, and ends the answer', async () => {
  const { url } = await watching();
  const { get } = store;
  store.get = () => {
    const body = Readable.from(
      (function* broken() {
        yield Buffer.alloc(1000);
        throw new Error('read ECONNRESET');
      })(),
    );
    const all = { length: FILE.length, totalLength: FILE.length, contentType: 'video/mp4' };
    return Promise.resolve({ body, ...all });
  };
  await expect(load(url)).rejects.toThrow();
  store.get = get;
  expect(w.logLines()).toContainEqual(
    expect.objectContaining({ code: 'storage_unavailable', error: 'read ECONNRESET' }),
  );
});

describe('a player on a real connection', () => {
  it('can leave half way without the server reading on or logging a failure', async () => {
    const server: Server = w.server.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = server.address() as AddressInfo;
    const { url } = await watching();
    let body: Readable | undefined;
    const { get } = store;
    store.get = () => {
      body = Readable.from(
        (function* forever() {
          for (;;) {
            yield Buffer.alloc(64 * 1024);
          }
        })(),
      );
      const all = { length: FILE.length, totalLength: FILE.length, contentType: 'video/mp4' };
      return Promise.resolve({ body, ...all });
    };
    const before = w.logLines().length;
    await new Promise<void>((resolve) => {
      const req = httpGet({ port, path: url }, (res: IncomingMessage) => {
        res.once('data', () => {
          req.destroy();
          resolve();
        });
        res.on('error', () => undefined);
      });
      req.on('error', () => undefined);
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    store.get = get;
    expect(body?.destroyed).toBe(true);
    const failures = w
      .logLines()
      .slice(before)
      .filter((line) => Number(line.level) >= 50);
    expect(failures).toEqual([]);
    await new Promise((resolve) => server.close(resolve));
  });
});

it('keeps enrolment as the only way in: an author who is not enrolled cannot launch', async () => {
  const { courseId } = await watching();
  const author = await w.actor(['author']);
  expect(codeOf(await author.call('post', `/me/courses/${courseId}/launch`))).toBe('not_enrolled');
  expect(await w.db.select().from(enrolments).where(eq(enrolments.userId, author.id))).toEqual([]);
});
