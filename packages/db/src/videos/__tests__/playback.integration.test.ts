import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deactivate, seedEnrolment, unnamed, VIDEO_CONTENT } from '../../__tests__/course-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import {
  seedCourseFile,
  seedFileEnrolment,
  seedVideo,
  READY,
} from '../../__tests__/video-seeds.js';
import { updateCourse } from '../../courses/authoring.js';
import { removeEnrolment } from '../../courses/enrolments.js';
import { launchCourse } from '../../courses/launch.js';
import { reportProgress } from '../../courses/progress.js';
import * as schema from '../../schema.js';
import { grantPlayback, mediaFor, tokenHashOf, type PlaybackRequest } from '../playback.js';

const { attempts, courses, videoPlaybackGrants } = schema;

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

type Enrolment = Awaited<ReturnType<typeof seedFileEnrolment>>;

async function launchedRequest(
  enrolment: Pick<Enrolment, 'organisationId' | 'userId' | 'courseId'>,
) {
  const launched = await launchCourse(t.db, enrolment);
  if (launched.status !== 'launched') {
    throw new Error(launched.status);
  }
  return {
    organisationId: enrolment.organisationId,
    userId: enrolment.userId,
    attemptId: launched.attempt.id,
    launchId: launched.launchId,
  } satisfies PlaybackRequest;
}

async function granted(request: PlaybackRequest) {
  const result = await grantPlayback(t.db, request);
  if (result.status !== 'granted') {
    throw new Error(result.status);
  }
  return result;
}

async function watching() {
  const enrolment = await seedFileEnrolment(t.db, org);
  const request = await launchedRequest(enrolment);
  return { enrolment, request, grant: await granted(request) };
}

describe('granting playback', () => {
  it('gives a token kept only as a hash, for half an hour at least', async () => {
    const { request, grant } = await watching();
    expect(grant.token).toMatch(/^[\w-]{43}$/);
    expect(grant.contentType).toBe('video/mp4');
    const [row] = await t.db
      .select()
      .from(videoPlaybackGrants)
      .where(eq(videoPlaybackGrants.attemptId, request.attemptId));
    expect(row.tokenHash).toBe(tokenHashOf(grant.token));
    expect(JSON.stringify(row)).not.toContain(grant.token);
    const lifetime = (grant.expiresAt.getTime() - Date.now()) / 1000;
    expect(lifetime).toBeGreaterThan(1800 - 60);
    expect(lifetime).toBeLessThanOrEqual(1800 + 1);
  });

  it('lasts twice the length of a longer video', async () => {
    const enrolment = await seedFileEnrolment(t.db, org);
    await t.db
      .update(schema.videos)
      .set({ durationSeconds: 3600 })
      .where(eq(schema.videos.id, enrolment.videoId));
    const grant = await granted(await launchedRequest(enrolment));
    const lifetime = (grant.expiresAt.getTime() - Date.now()) / 1000;
    expect(lifetime).toBeGreaterThan(7200 - 60);
    expect(lifetime).toBeLessThanOrEqual(7200 + 1);
  });

  it('caps the lifetime at four hours for a long video', async () => {
    const enrolment = await seedFileEnrolment(t.db, org);
    await t.db
      .update(schema.videos)
      .set({ durationSeconds: 86_400 })
      .where(eq(schema.videos.id, enrolment.videoId));
    const grant = await granted(await launchedRequest(enrolment));
    expect((grant.expiresAt.getTime() - Date.now()) / 1000).toBeLessThanOrEqual(4 * 3600 + 1);
  });

  it('gives a finished learner a new one, to watch again', async () => {
    const { request } = await watching();
    await t.db
      .update(attempts)
      .set({ completedAt: new Date(), progress: 1 })
      .where(eq(attempts.id, request.attemptId));
    expect((await grantPlayback(t.db, request)).status).toBe('granted');
  });

  it('forgets the place in a file that was replaced while the player was open, once', async () => {
    const { enrolment, request } = await watching();
    // Watched time is counted over the whole attempt, whichever file was playing.
    const report = (watchedSeconds: number, positionSeconds: number) =>
      reportProgress(t.db, { ...request, watchedSeconds, positionSeconds });
    const placeAtNextLaunch = async () => {
      const launched = await launchCourse(t.db, enrolment);
      return launched.status === 'launched' ? launched.attempt.positionSeconds : launched.status;
    };
    await report(100, 100);
    await seedCourseFile(t.db, org, enrolment.courseId);
    await granted(request);
    await report(140, 40);
    await granted(request);
    expect(await placeAtNextLaunch()).toBe(40);
  });

  it.each([
    ['an earlier launch', 'superseded'],
    ['another person', 'not_found'],
    ['a removed enrolment', 'not_enrolled'],
    ['a deactivated person', 'deactivated'],
    ['an unpublished course', 'not_published'],
  ])('refuses %s', async (what, status) => {
    const { enrolment, request } = await watching();
    const ask = { ...request };
    if (what === 'an earlier launch') {
      await launchedRequest(enrolment);
    }
    if (what === 'another person') {
      ask.userId = (await seedEnrolment(t.db, org)).userId;
    }
    if (what === 'a removed enrolment') {
      await removeEnrolment(t.db, enrolment);
    }
    if (what === 'a deactivated person') {
      await deactivate(t.db, enrolment.userId);
    }
    if (what === 'an unpublished course') {
      await t.db
        .update(courses)
        .set({ published: false })
        .where(eq(courses.id, enrolment.courseId));
    }
    expect(await grantPlayback(t.db, ask)).toEqual({ status });
  });

  it('keeps the place in an address that took the place of a file', async () => {
    const { enrolment, request } = await watching();
    await reportProgress(t.db, { ...request, watchedSeconds: 100, positionSeconds: 100 });
    await updateCourse(t.db, unnamed(org), enrolment.courseId, {
      content: {
        kind: 'video',
        contentUrl: 'https://example.test/other.mp4',
        completionRule: 'watched_share',
        completionPercent: 90,
        durationSeconds: 600,
      },
    });
    const place = async (positionSeconds?: number) => {
      const launched = await launchCourse(t.db, enrolment);
      if (launched.status !== 'launched') {
        throw new Error(launched.status);
      }
      if (positionSeconds !== undefined) {
        const { launchId } = launched;
        const report = { ...request, launchId, positionSeconds, watchedSeconds: 140 };
        await reportProgress(t.db, report);
      }
      return launched.attempt.positionSeconds;
    };
    expect(await place(40)).toBe(0);
    expect(await place()).toBe(40);
    expect(await place()).toBe(40);
  });

  it('refuses a course that plays an address', async () => {
    const enrolment = await seedEnrolment(t.db, org, VIDEO_CONTENT);
    expect(await grantPlayback(t.db, await launchedRequest(enrolment))).toEqual({
      status: 'no_file',
    });
  });
});

describe('what a token loads', () => {
  it('is the file of the grant while the learner may watch it', async () => {
    const { enrolment, grant } = await watching();
    expect(await mediaFor(t.db, grant.token)).toEqual({
      storageKey: `videos/${org}/${enrolment.videoId}`,
      byteSize: 20 * 1024 * 1024,
      contentType: 'video/mp4',
    });
  });

  it.each([
    'expired',
    'enrolment removed',
    'person deactivated',
    'course unpublished',
    'file replaced',
    'unknown token',
  ])('is nothing once %s', async (what) => {
    const { enrolment, request, grant } = await watching();
    let token = grant.token;
    if (what === 'expired') {
      await t.db
        .update(videoPlaybackGrants)
        .set({ expiresAt: sql`now() - interval '1 second'` })
        .where(eq(videoPlaybackGrants.attemptId, request.attemptId));
    }
    if (what === 'enrolment removed') {
      await removeEnrolment(t.db, enrolment);
    }
    if (what === 'person deactivated') {
      await deactivate(t.db, enrolment.userId);
    }
    if (what === 'course unpublished') {
      await t.db
        .update(courses)
        .set({ published: false })
        .where(eq(courses.id, enrolment.courseId));
    }
    if (what === 'file replaced') {
      const next = await seedVideo(t.db, org, enrolment.courseId, READY);
      await t.db
        .update(courses)
        .set({ videoId: next.id })
        .where(eq(courses.id, enrolment.courseId));
    }
    if (what === 'unknown token') {
      token = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
    }
    expect(await mediaFor(t.db, token)).toBeUndefined();
  });
});
