import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import {
  expire,
  READY,
  seedCourseFile,
  seedFileEnrolment,
  seedVideo,
} from '../../__tests__/video-seeds.js';
import { launchCourse } from '../../courses/launch.js';
import * as schema from '../../schema.js';
import { grantPlayback } from '../playback.js';
import {
  claimVideoGarbage,
  forgetExpiredGrants,
  forgetVideos,
  knownStorageUploads,
} from '../sweep.js';

const { courses, videoPlaybackGrants, videos } = schema;

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const stateOf = async (id: string) =>
  (await t.db.select().from(videos).where(eq(videos.id, id)))[0]?.state;

describe('the sweep', () => {
  it('takes exactly what nobody wants', async () => {
    const courseId = await seedCourse(t.db, org, { published: false });
    const open = await seedVideo(t.db, org, courseId);
    const stale = await seedVideo(t.db, org, courseId);
    await expire(t.db, stale.id);
    const staleCompleting = await seedVideo(t.db, org, courseId, { state: 'completing' });
    await expire(t.db, staleCompleting.id);
    const completing = await seedVideo(t.db, org, courseId, { state: 'completing' });
    const playing = await seedCourseFile(
      t.db,
      org,
      await seedCourse(t.db, org, { published: false }),
    );
    const replaced = await seedVideo(t.db, org, courseId, READY);
    const orphan = await seedVideo(t.db, org, null, READY);
    const justReady = await seedVideo(t.db, org, courseId, { ...READY, readyAt: new Date() });
    const halfDone = await seedVideo(t.db, org, courseId, { state: 'deleting' });

    const claimed = new Set((await claimVideoGarbage(t.db, 1000)).map((row) => row.id));

    for (const kept of [open, completing, playing, justReady]) {
      expect(claimed.has(kept.id)).toBe(false);
      expect(await stateOf(kept.id)).toBe(kept.state);
    }
    for (const gone of [stale, staleCompleting, replaced, orphan, halfDone]) {
      expect(claimed.has(gone.id)).toBe(true);
      expect(await stateOf(gone.id)).toBe('deleting');
    }
  });

  it('forgets only rows still marked, and says which storage uploads a row knows', async () => {
    const marked = await seedVideo(t.db, org, null, { state: 'deleting', storageUploadId: 'up-1' });
    const open = await seedVideo(t.db, org, null, { storageUploadId: 'up-2' });
    expect(await knownStorageUploads(t.db, ['up-1', 'up-2', 'up-3'])).toEqual(
      new Set(['up-1', 'up-2']),
    );
    await forgetVideos(t.db, [marked.id, open.id]);
    expect(await stateOf(marked.id)).toBeUndefined();
    expect(await stateOf(open.id)).toBe('uploading');
  });

  it("forgets expired grants, and a file's grants go with it", async () => {
    const enrolment = await seedFileEnrolment(t.db, org);
    const launched = await launchCourse(t.db, enrolment);
    if (launched.status !== 'launched') {
      throw new Error(launched.status);
    }
    const request = { ...enrolment, attemptId: launched.attempt.id, launchId: launched.launchId };
    await grantPlayback(t.db, request);
    await grantPlayback(t.db, request);
    const grants = () =>
      t.db
        .select()
        .from(videoPlaybackGrants)
        .where(eq(videoPlaybackGrants.videoId, enrolment.videoId));
    const [first] = await grants();
    await t.db
      .update(videoPlaybackGrants)
      .set({ expiresAt: sql`now() - interval '1 second'` })
      .where(eq(videoPlaybackGrants.tokenHash, first.tokenHash));
    expect(await forgetExpiredGrants(t.db)).toBeGreaterThanOrEqual(1);
    expect(await grants()).toHaveLength(1);
    await t.db
      .update(courses)
      .set({ videoId: null, contentUrl: 'https://example.test/v.mp4' })
      .where(eq(courses.id, enrolment.courseId));
    const [claimed] = (await claimVideoGarbage(t.db, 1000)).filter(
      (row) => row.id === enrolment.videoId,
    );
    await forgetVideos(t.db, [claimed.id]);
    expect(await grants()).toHaveLength(0);
  });
});
