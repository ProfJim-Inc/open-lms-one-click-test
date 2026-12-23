import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { grantPlayback, launchCourse, schema } from '@open-lms/db';
import {
  expire,
  openTestDb,
  READY,
  seedCourse,
  seedCourseFile,
  seedFileEnrolment,
  seedOrganisation,
  seedVideo,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { Readable } from 'node:stream';
import { type LogEntry } from '../../http/request-context.js';
import { memoryMediaStore } from '../../storage/memory-multipart.js';
import { sweepVideos } from '../sweep.js';

const DAY = 24 * 60 * 60 * 1000;

let t: OpenTestDb;
let org: string;
beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});
afterAll(() => t.close());

const rowOf = async (id: string) =>
  (await t.db.select().from(schema.videos).where(eq(schema.videos.id, id)))[0];
const bytes = { length: 1, contentType: 'video/mp4' };

it('removes unwanted files and uploads from storage and the database, and nothing else', async () => {
  const store = memoryMediaStore();
  const courseId = await seedCourse(t.db, org, { published: false });
  const playing = await seedCourseFile(t.db, org, courseId);
  const replaced = await seedVideo(t.db, org, courseId, READY);
  for (const { storageKey } of [playing, replaced]) {
    await store.put(storageKey, Readable.from([Buffer.from('v')]), bytes);
  }
  const open = await seedVideo(t.db, org, courseId, {
    storageUploadId: await store.start('videos/o'),
  });
  const stale = await seedVideo(t.db, org, courseId, {
    storageUploadId: await store.start('videos/s'),
  });
  await expire(t.db, stale.id);
  const stray = await store.start('videos/stray');

  await sweepVideos(t.db, store, () => undefined);
  expect(store.keys()).toEqual([playing.storageKey]);
  expect([...store.uploads.keys()]).toEqual([open.storageUploadId, stray]);
  expect([await rowOf(replaced.id), await rowOf(stale.id)]).toEqual([undefined, undefined]);
  expect((await rowOf(playing.id)).state).toBe('ready');

  await sweepVideos(t.db, store, () => undefined, Date.now() + DAY + 1000);
  expect([...store.uploads.keys()]).toEqual([open.storageUploadId]);
});

it('goes on with the other steps when storage cannot list its uploads', async () => {
  const store = memoryMediaStore();
  store.openUploads = () => Promise.reject(new Error('timed out'));
  const enrolment = await seedFileEnrolment(t.db, org);
  const launched = await launchCourse(t.db, enrolment);
  if (launched.status !== 'launched') {
    throw new Error(launched.status);
  }
  const request = { ...enrolment, attemptId: launched.attempt.id, launchId: launched.launchId };
  await grantPlayback(t.db, request);
  await t.db.update(schema.videoPlaybackGrants).set({ expiresAt: new Date(0) });
  const lines: LogEntry[] = [];
  await sweepVideos(t.db, store, (line) => lines.push(line));
  expect(lines).toContainEqual(expect.objectContaining({ step: 'uploads', error: 'timed out' }));
  expect(await t.db.select().from(schema.videoPlaybackGrants)).toEqual([]);
});

it('keeps the record of a file storage would not remove, and tries again', async () => {
  const store = memoryMediaStore();
  const replaced = await seedVideo(t.db, org, null, READY);
  const { deletePrefix } = store;
  store.deletePrefix = () => Promise.reject(new Error('connection reset'));
  const lines: LogEntry[] = [];
  await sweepVideos(t.db, store, (line) => lines.push(line));
  expect(lines[0]).toMatchObject({
    level: 'error',
    videoId: replaced.id,
    error: 'connection reset',
  });
  expect((await rowOf(replaced.id)).state).toBe('deleting');
  store.deletePrefix = deletePrefix;
  await sweepVideos(t.db, store, () => undefined);
  expect(await rowOf(replaced.id)).toBeUndefined();
});
