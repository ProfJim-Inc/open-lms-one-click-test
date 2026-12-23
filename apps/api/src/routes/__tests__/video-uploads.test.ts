import { request as httpRequest, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';
import { S3ServiceException } from '@aws-sdk/client-s3';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { schema } from '@open-lms/db';
import { seedCourse, seedEnrolment, LINK_CONTENT, VIDEO_CONTENT } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';
import { memoryMediaStore } from '../../storage/memory-multipart.js';
import { box, h264, mp4, pictures } from '../../videos/probe/__tests__/media-bytes.js';
import { videoLimits } from '../../videos/settings.js';

const PART = 5 * 1024 * 1024;
const LIMITS = { ...videoLimits(), partSize: PART, maxBytes: 3 * PART, openPerOrganisation: 500 };
const TWO_PARTS = mp4({ media: box('mdat', Buffer.alloc(PART)) });
const VIDEO_LINK = { kind: 'video', url: 'https://example.test/v.mp4' } as const;
const EMPTY = { published: false, kind: null, contentUrl: null, completionRule: null } as const;

const store = memoryMediaStore();
let w: World;
let author: Actor;
let courseId: string;

beforeAll(async () => {
  w = await openWorld({ media: store, videoLimits: LIMITS });
  author = await w.actor(['author']);
});
beforeEach(async () => {
  courseId = await seedCourse(w.db, w.org, EMPTY);
});
afterEach(() => void vi.restoreAllMocks());
afterAll(() => w.close());

const OCTETS = 'application/octet-stream';
const start = (byteSize: number, by = author, course = courseId) =>
  by.call('post', `/courses/${course}/video-uploads`, { fileName: 'Lesson 1.mp4', byteSize });
const part = (uploadId: string, number: number, bytes: Buffer, by = author) =>
  by.upload(`/video-uploads/${uploadId}/parts/${number}`, bytes, OCTETS);
const complete = (uploadId: string, by = author) =>
  by.call('post', `/video-uploads/${uploadId}/complete`);
const codeOf = (res: { body: unknown }) => (res.body as { error?: { code: string } }).error?.code;

async function started(byteSize: number): Promise<string> {
  const res = await start(byteSize);
  expect(res.status).toBe(201);
  return (res.body as { uploadId: string }).uploadId;
}

async function uploaded(bytes: Buffer): Promise<string> {
  const uploadId = await started(bytes.length);
  for (let n = 1; (n - 1) * PART < bytes.length; n += 1) {
    const res = await part(uploadId, n, bytes.subarray((n - 1) * PART, n * PART));
    expect(res.status).toBe(200);
  }
  return uploadId;
}

describe('uploading a video', () => {
  it('takes parts in any order, says what is there, and makes the course a video', async () => {
    const res = await start(TWO_PARTS.length);
    expect(res.body).toMatchObject({ partSize: PART, partCount: 2, receivedParts: [], courseId });
    const { uploadId } = res.body as { uploadId: string };

    expect((await part(uploadId, 2, TWO_PARTS.subarray(PART))).body).toEqual({
      partNumber: 2,
      byteSize: TWO_PARTS.length - PART,
    });
    const half = await author.call('get', `/video-uploads/${uploadId}`);
    expect(half.body).toMatchObject({ receivedParts: [2], state: 'uploading' });
    const early = await complete(uploadId);
    expect([early.status, codeOf(early)]).toEqual([409, 'conflict']);
    expect((await part(uploadId, 1, TWO_PARTS.subarray(0, PART))).status).toBe(200);

    const done = await complete(uploadId);
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({
      id: courseId,
      content: {
        kind: 'video',
        url: null,
        durationSeconds: 60,
        completionPercent: 90,
        file: { fileName: 'Lesson 1.mp4', byteSize: TWO_PARTS.length, contentType: 'video/mp4' },
      },
    });
    expect((await author.call('get', `/courses/${courseId}`)).body).toEqual(done.body);
    expect((await author.call('post', `/courses/${courseId}/publish`)).status).toBe(200);
  });

  it('answers a second complete with the course, for a caller who lost the first answer', async () => {
    const uploadId = await uploaded(mp4());
    const first = await complete(uploadId);
    const second = await complete(uploadId);
    expect([second.status, second.body]).toEqual([200, first.body]);
  });

  it('carries on when an earlier complete joined the file and then failed', async () => {
    const uploadId = await uploaded(mp4());
    const { get } = store;
    store.get = () => Promise.reject(new Error('connection reset'));
    const failed = await complete(uploadId);
    store.get = get;
    expect([failed.status, codeOf(failed)]).toEqual([503, 'storage_unavailable']);
    const { body } = await author.call('get', `/video-uploads/${uploadId}`);
    expect(body).toMatchObject({ receivedParts: [1], partCount: 1, state: 'uploading' });
    expect((await complete(uploadId)).status).toBe(200);
  });

  it('can be completed again after storage broke off while the file was checked', async () => {
    const uploadId = await uploaded(mp4());
    const { get } = store;
    const broken = vi.spyOn(store, 'get').mockImplementation(async (...asked) => {
      const found = await get(...asked);
      const body = Readable.from(
        (function* half() {
          yield Buffer.alloc(1);
          throw new Error('read ECONNRESET');
        })(),
      );
      return found && { ...found, body };
    });
    const failed = await complete(uploadId);
    broken.mockRestore();
    expect([failed.status, codeOf(failed)]).toEqual([503, 'storage_unavailable']);
    expect((await complete(uploadId)).status).toBe(200);
  });

  it('takes a part again that storage refused, and joins the right file', async () => {
    const uploadId = await started(TWO_PARTS.length);
    const parts = [TWO_PARTS.subarray(0, PART), TWO_PARTS.subarray(PART)];
    // As SeaweedFS does on a full disk: it reads the part, then fails.
    const refusing = vi.spyOn(store, 'putPart').mockImplementation(async (_k, _u, _n, { body }) => {
      await finished(body.resume());
      throw new S3ServiceException({
        name: 'InternalError',
        $fault: 'server',
        $metadata: { httpStatusCode: 500 },
      });
    });
    const refused = [await part(uploadId, 1, parts[0]), await part(uploadId, 2, parts[1])];
    refusing.mockRestore();
    expect(refused.map((res) => [res.status, codeOf(res)])).toEqual(
      Array(2).fill([503, 'storage_unavailable']),
    );
    expect(JSON.stringify(refused[0]?.body)).toContain('It may be full: ask an admin');
    const { body } = await author.call('get', `/video-uploads/${uploadId}`);
    expect(body).toMatchObject({ receivedParts: [], state: 'uploading' });
    for (const n of [1, 2]) {
      expect((await part(uploadId, n, parts[n - 1])).status).toBe(200);
    }
    expect((await complete(uploadId)).status).toBe(200);
    const video = await w.db.query.videos.findFirst({ where: (v, { eq }) => eq(v.id, uploadId) });
    expect(store.objects.get(video?.storageKey ?? '')?.bytes.equals(TWO_PARTS)).toBe(true);
  });

  it.each([
    ['too short', mp4().length - 1],
    ['too long', mp4().length + 1],
  ])('refuses a part that is %s and keeps none of it', async (_, announced) => {
    const uploadId = await started(announced);
    const res = await part(uploadId, 1, mp4());
    expect([res.status, codeOf(res)]).toEqual([400, 'validation_failed']);
    const { body } = await author.call('get', `/video-uploads/${uploadId}`);
    expect((body as { receivedParts: number[] }).receivedParts).toEqual([]);
  });

  it('refuses a course made of modules, before storage hears of it', async () => {
    const starting = vi.spyOn(store, 'start');
    const modules = [{ title: 'Basics', items: [] }];
    const path = `/courses/${courseId}/modules`;
    expect((await author.call('put', path, { revision: 0, modules })).status).toBe(200);
    const res = await start(10);
    expect([res.status, codeOf(res)]).toEqual([409, 'conflict']);
    expect(JSON.stringify(res.body)).toContain('made of modules');
    expect(starting).not.toHaveBeenCalled();
  });

  it('refuses a part the upload does not have', async () => {
    const uploadId = await started(10);
    expect((await part(uploadId, 2, Buffer.alloc(10))).status).toBe(400);
  });

  it('refuses a file that does not start like a video, before storing any of it', async () => {
    const page = Buffer.from('<!doctype html><script>alert(1)</script>');
    const uploadId = await started(page.length);
    const res = await part(uploadId, 1, page);
    expect([res.status, codeOf(res)]).toEqual([415, 'unsupported_video']);
    const { body } = await author.call('get', `/video-uploads/${uploadId}`);
    expect((body as { receivedParts: number[] }).receivedParts).toEqual([]);
  });

  it('answers the refusal of a large part on a connection that still works', async () => {
    const page = Buffer.alloc(PART, '<p>');
    const uploadId = await started(page.length);
    const res = await part(uploadId, 1, page);
    expect([res.status, codeOf(res)]).toEqual([415, 'unsupported_video']);
  });

  it('refuses a file browsers cannot play, leaves the course alone, and ends the upload', async () => {
    const uploadId = await uploaded(mp4({ tracks: [pictures('hvc1')] }));
    const res = await complete(uploadId);
    expect([res.status, codeOf(res)]).toEqual([422, 'video_unreadable']);
    expect((res.body as { error: { message: string } }).error.message).toContain('H.264');
    expect((await complete(uploadId)).status).toBe(404);
    const { body } = await author.call('get', `/courses/${courseId}`);
    expect((body as { content: unknown }).content).toBeNull();
  });

  it('replaces the video of a course, which stays published', async () => {
    const live = await seedCourse(w.db, w.org, VIDEO_CONTENT);
    courseId = live;
    const res = await complete(await uploaded(mp4({ tracks: [h264()] })));
    expect(res.body).toMatchObject({
      published: true,
      content: { url: null, durationSeconds: 60 },
    });
  });

  it('leaves an audit trail an admin can read', async () => {
    const first = await uploaded(mp4());
    await complete(first);
    const second = await uploaded(mp4());
    await complete(second);
    const uploadId = await started(10);
    await author.call('delete', `/video-uploads/${uploadId}`);
    await author.call('patch', `/courses/${courseId}`, { content: { ...VIDEO_LINK } });
    const admin = await w.actor(['admin']);
    const res = await admin.call('get', '/audit-events?limit=8');
    expect(res.status).toBe(200);
    const { items } = res.body as { items: { action: string; details: unknown }[] };
    expect(items.map(({ action, details }) => [action, details])).toEqual(
      expect.arrayContaining([
        ['video_upload.started', {}],
        ['video_upload.cancelled', {}],
        ['course.video_attached', { videoId: first, contentType: 'video/mp4' }],
        [
          'course.video_attached',
          { videoId: second, contentType: 'video/mp4', replacedVideoId: first },
        ],
        ['course.video_detached', { videoId: second }],
      ]),
    );
  });

  it('refuses a file over the limit and a link course people have started', async () => {
    const large = await start(LIMITS.maxBytes + 1);
    expect([large.status, codeOf(large)]).toEqual([413, 'payload_too_large']);
    const enrolment = await seedEnrolment(w.db, w.org, LINK_CONTENT);
    const attempt = { organisationId: w.org, enrolmentId: enrolment.id };
    await w.db.insert(schema.attempts).values(attempt);
    const link = await start(10, author, enrolment.courseId);
    expect([link.status, codeOf(link)]).toEqual([409, 'conflict']);
  });

  it('can be cancelled', async () => {
    const uploadId = await started(10);
    expect((await author.call('delete', `/video-uploads/${uploadId}`)).body).toEqual({ uploadId });
    expect((await author.call('get', `/video-uploads/${uploadId}`)).status).toBe(404);
    expect((await part(uploadId, 1, Buffer.alloc(10))).status).toBe(404);
  });

  it('cannot be cancelled while it is being completed', async () => {
    const uploadId = await uploaded(mp4());
    let cancelled: { status: number } | undefined;
    const { sizeOf } = store;
    store.sizeOf = async (key) => {
      cancelled = await author.call('delete', `/video-uploads/${uploadId}`);
      return sizeOf(key);
    };
    const done = await complete(uploadId);
    store.sizeOf = sizeOf;
    expect([cancelled?.status, done.status]).toEqual([409, 200]);
  });

  it('is found again through its course when its id was lost', async () => {
    const uploadId = await started(TWO_PARTS.length);
    await part(uploadId, 2, TWO_PARTS.subarray(PART));
    const path = `/courses/${courseId}/video-uploads`;
    const one = await author.call('get', `/video-uploads/${uploadId}`);
    expect((await author.call('get', path)).body).toEqual({ items: [one.body] });
    const stranger = await w.actor(['author'], w.otherOrg);
    expect((await stranger.call('get', path)).status).toBe(404);
  });

  it('is hidden from an author of another organisation', async () => {
    const stranger = await w.actor(['author'], w.otherOrg);
    const uploadId = await uploaded(mp4());
    const answers = await Promise.all([
      start(10, stranger),
      stranger.call('get', `/video-uploads/${uploadId}`),
      part(uploadId, 1, mp4(), stranger),
      complete(uploadId, stranger),
      stranger.call('delete', `/video-uploads/${uploadId}`),
    ]);
    expect(answers.map((res) => res.status)).toEqual([404, 404, 404, 404, 404]);
    expect((await complete(uploadId)).status).toBe(200);
  });

  it('needs the right to manage courses, checked before a byte is read', async () => {
    const learner = await w.actor(['learner']);
    const uploadId = await started(10);
    expect((await part(uploadId, 1, mp4(), learner)).status).toBe(403);
    expect((await start(10, learner)).status).toBe(403);
  });

  it('says storage is unavailable when it does not answer, and leaves no upload open', async () => {
    const { start: begin } = store;
    store.start = () => Promise.reject(new Error('connect ECONNREFUSED'));
    const res = await start(10);
    store.start = begin;
    expect([res.status, codeOf(res)]).toEqual([503, 'storage_unavailable']);
    const open = await w.db.query.videos.findMany({
      where: (v, { eq }) => eq(v.courseId, courseId),
    });
    expect(open.map((video) => video.state)).toEqual(['deleting']);
  });
});

describe('a part over a real connection', () => {
  let server: Server;
  let port: number;
  beforeAll(async () => {
    server = w.server.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    ({ port } = server.address() as AddressInfo);
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const sending = (uploadId: string, extra: Record<string, string>) => {
    const headers = {
      authorization: `Bearer ${author.token}`,
      'content-type': OCTETS,
      ...extra,
    };
    return httpRequest({
      port,
      path: `/video-uploads/${uploadId}/parts/1`,
      method: 'PUT',
      headers,
    });
  };

  it('is not kept when the sender goes away half way', async () => {
    const uploadId = await started(PART);
    const req = sending(uploadId, { 'content-length': String(PART) });
    req.on('error', () => undefined);
    req.write(mp4());
    await new Promise((resolve) => setTimeout(resolve, 100));
    req.destroy();
    await new Promise((resolve) => setTimeout(resolve, 100));
    const { body } = await author.call('get', `/video-uploads/${uploadId}`);
    expect(body).toMatchObject({ receivedParts: [], state: 'uploading' });
  });

  it('is refused without a Content-Length', async () => {
    const uploadId = await started(mp4().length);
    const req = sending(uploadId, {});
    const status = new Promise((resolve) => {
      req.on('response', (res) => {
        res.resume();
        resolve(res.statusCode);
      });
    });
    req.write(mp4());
    req.end();
    expect(await status).toBe(400);
  });
});

describe('without storage', () => {
  it('answers that it is unavailable, on every route of it', async () => {
    const bare = await openWorld();
    const by = await bare.actor(['author']);
    const id = '0d9c3b49-8a51-4d39-9d4e-4f7b4b9f6a11';
    const answers = [
      await by.call('post', `/courses/${id}/video-uploads`, { fileName: 'a.mp4', byteSize: 1 }),
      await by.call('get', `/video-uploads/${id}`),
      await by.call('post', `/me/attempts/${id}/playback`, { launchId: id }),
      await by.call('get', '/media/videos/anything'),
    ];
    expect(answers.map(codeOf)).toEqual(Array(4).fill('storage_unavailable'));
    await bare.close();
  });
});
