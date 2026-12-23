import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  COACH_CONTENT,
  ROLEPLAY_CONTENT,
  seedCourse,
  seedEnrolment,
  VIDEO_CONTENT,
} from '../../__tests__/course-seeds.js';
import { seedLtiLearner } from '../../__tests__/lti-seeds.js';
import { seedModule } from '../../__tests__/module-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { seedFileEnrolment, seedVideo } from '../../__tests__/video-seeds.js';
import { type AuditActor } from '../../audit.js';
import { updateCourse } from '../../courses/authoring.js';
import { launchCourse } from '../../courses/launch.js';
import { findCourseModules, saveCourseModules } from '../../courses/modules/index.js';
import { reportProgress } from '../../courses/progress.js';
import * as schema from '../../schema.js';
import { attachVideo, findAttachedCourse, type ProbedVideo } from '../attach.js';

const { attempts, auditEvents, courses } = schema;

const PROBED: ProbedVideo = { contentType: 'video/webm', codecs: 'vp9,opus', durationSeconds: 300 };

let t: OpenTestDb;
let org: string;
let actor: AuditActor;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  actor = { id: await seedPerson(t.db, org), organisationId: org, requestId: 'req-a' };
});

afterAll(async () => {
  await t.close();
});

const courseRow = async (id: string) =>
  (await t.db.select().from(courses).where(eq(courses.id, id)))[0];
const completing = (courseId: string | null) =>
  seedVideo(t.db, org, courseId, { state: 'completing' });

async function attached(videoId: string) {
  const result = await attachVideo(t.db, actor, videoId, PROBED);
  if (result.status !== 'attached') {
    throw new Error(result.status);
  }
  return result;
}

describe('attaching an uploaded file', () => {
  it('makes an empty course a video of the file, with the length read from it', async () => {
    const courseId = await seedCourse(t.db, org, {
      published: false,
      kind: null,
      contentUrl: null,
      completionRule: null,
    });
    const video = await completing(courseId);
    const result = await attached(video.id);
    expect(result.replacedVideoId).toBeNull();
    expect(result.video).toMatchObject({ state: 'ready', ...PROBED });
    expect(await courseRow(courseId)).toMatchObject({
      kind: 'video',
      contentUrl: null,
      videoId: video.id,
      durationSeconds: 300,
      completionRule: 'watched_share',
      completionPercent: 90,
    });
  });

  it('replaces an address, keeping the share the author chose', async () => {
    const courseId = await seedCourse(t.db, org, { ...VIDEO_CONTENT, completionPercent: 70 });
    const video = await completing(courseId);
    await attached(video.id);
    expect(await courseRow(courseId)).toMatchObject({ completionPercent: 70, contentUrl: null });
  });

  it('takes an id in capitals, as Postgres does', async () => {
    const video = await completing(await seedCourse(t.db, org, VIDEO_CONTENT));
    const result = await attached(video.id.toUpperCase());
    expect(result.course.videoId).toBe(video.id);
  });

  it('replaces an earlier file and records which one', async () => {
    const enrolment = await seedFileEnrolment(t.db, org);
    const video = await completing(enrolment.courseId);
    const result = await attached(video.id);
    expect(result.replacedVideoId).toBe(enrolment.videoId);
    const [event] = await t.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.targetId, enrolment.courseId));
    expect(event).toMatchObject({
      action: 'course.video_attached',
      targetType: 'course',
      details: {
        videoId: video.id,
        replacedVideoId: enrolment.videoId,
        contentType: 'video/webm',
      },
    });
  });

  it('keeps every attempt as it was, and restarts the place in the video at the next launch', async () => {
    const enrolment = await seedFileEnrolment(t.db, org);
    const first = await launchCourse(t.db, enrolment);
    if (first.status !== 'launched') {
      throw new Error(first.status);
    }
    await t.db
      .update(attempts)
      .set({
        timeSpentSeconds: 120,
        progress: 0.2,
        state: {
          ...{ launchId: first.launchId, videoId: enrolment.videoId },
          positionSeconds: 130,
        },
      })
      .where(eq(attempts.id, first.attempt.id));
    const sameFile = await launchCourse(t.db, enrolment);
    expect(sameFile.status === 'launched' && sameFile.attempt.positionSeconds).toBe(130);
    const before = (await t.db.select().from(attempts).where(eq(attempts.id, first.attempt.id)))[0];

    await attached((await completing(enrolment.courseId)).id);

    const after = (await t.db.select().from(attempts).where(eq(attempts.id, first.attempt.id)))[0];
    expect(after).toEqual(before);
    const relaunch = await launchCourse(t.db, enrolment);
    expect(relaunch).toMatchObject({
      status: 'launched',
      attempt: { positionSeconds: 0, timeSpentSeconds: 120, progress: 0.2 },
    });
  });

  it('keeps a completion made against the old file', async () => {
    const enrolment = await seedFileEnrolment(t.db, org);
    const launched = await launchCourse(t.db, enrolment);
    if (launched.status !== 'launched') {
      throw new Error(launched.status);
    }
    await t.db
      .update(attempts)
      .set({ completedAt: new Date(), progress: 1 })
      .where(eq(attempts.id, launched.attempt.id));
    await attached((await completing(enrolment.courseId)).id);
    const report = await reportProgress(t.db, {
      ...enrolment,
      attemptId: launched.attempt.id,
      launchId: launched.launchId,
      watchedSeconds: 0,
      positionSeconds: 0,
    });
    expect(report.status === 'ok' && report.attempt.completedAt).not.toBeNull();
  });

  it('is found again by its file, within the organisation, until another replaces it', async () => {
    const courseId = await seedCourse(t.db, org, { ...VIDEO_CONTENT, published: false });
    const first = await completing(courseId);
    await attached(first.id);
    expect(await findAttachedCourse(t.db, org, first.id)).toMatchObject({ id: courseId });
    const elsewhere = await seedOrganisation(t.db);
    expect(await findAttachedCourse(t.db, elsewhere, first.id)).toBeUndefined();
    await attached((await completing(courseId)).id);
    expect(await findAttachedCourse(t.db, org, first.id)).toBeUndefined();
  });

  it('refuses an upload that is not completing, or whose course is gone', async () => {
    const courseId = await seedCourse(t.db, org);
    const open = await seedVideo(t.db, org, courseId);
    expect(await attachVideo(t.db, actor, open.id, PROBED)).toEqual({ status: 'not_completing' });
    const orphan = await completing(null);
    expect(await attachVideo(t.db, actor, orphan.id, PROBED)).toEqual({ status: 'not_found' });
    const elsewhere = { ...actor, organisationId: await seedOrganisation(t.db) };
    const mine = await completing(courseId);
    expect(await attachVideo(t.db, elsewhere, mine.id, PROBED)).toEqual({
      status: 'not_completing',
    });
  });

  it.each([
    ['link', {}],
    ['coach', COACH_CONTENT],
    ['roleplay', ROLEPLAY_CONTENT],
  ])('refuses to turn a %s people have started into a video', async (_kind, content) => {
    const enrolment = await seedEnrolment(t.db, org, content);
    await launchCourse(t.db, enrolment);
    const video = await completing(enrolment.courseId);
    expect(await attachVideo(t.db, actor, video.id, PROBED)).toEqual({ status: 'kind_in_use' });
  });
});

describe('an uploaded file and the modules of a course', () => {
  const EMPTY = { published: false, kind: null, contentUrl: null, completionRule: null } as const;
  const modulesOf = (courseId: string) => findCourseModules(t.db, org, courseId);

  it('leaves a course alone that was divided while the file came in', async () => {
    const courseId = await seedCourse(t.db, org, EMPTY);
    const video = await completing(courseId);
    await seedModule(t.db, { organisationId: org, courseId });
    const before = await courseRow(courseId);
    expect(await attachVideo(t.db, actor, video.id, PROBED)).toEqual({ status: 'has_modules' });
    expect(await courseRow(courseId)).toEqual(before);
  });

  it('refuses a save of its modules from before the file, and cannot be divided after', async () => {
    const courseId = await seedCourse(t.db, org, EMPTY);
    const save = (revision: number) =>
      saveCourseModules(t.db, actor, {
        courseId,
        revision,
        modules: [{ title: 'One', items: [] }],
      });
    const video = await completing(courseId);
    await attached(video.id);
    expect(await save(0)).toMatchObject({ status: 'modules_changed' });
    expect(await save(1)).toEqual({ status: 'not_an_item' });
    expect(await modulesOf(courseId)).toMatchObject({
      canChange: false,
      modules: [{ items: [{ kind: 'video', contentUrl: null, videoId: video.id }] }],
    });
    expect(await courseRow(courseId)).toMatchObject({ hasModules: false, videoId: video.id });
  });
});

it('turns a coach nobody has started into a video, with nothing left of the coach', async () => {
  const courseId = await seedCourse(t.db, org, COACH_CONTENT);
  const video = await completing(courseId);
  await attached(video.id);
  expect(await courseRow(courseId)).toMatchObject({
    kind: 'video',
    videoId: video.id,
    contentUrl: null,
    launchTargetId: null,
  });
});

it('turns an outside tool nobody has started into a video, with nothing left of the tool', async () => {
  const { courseId } = await seedLtiLearner(t.db, org);
  const video = await completing(courseId);
  await attached(video.id);
  expect(await courseRow(courseId)).toMatchObject({
    kind: 'video',
    videoId: video.id,
    contentUrl: null,
    ltiToolId: null,
  });
});

describe('changing a course that plays a file', () => {
  it('keeps the file when the content leaves the address out', async () => {
    const enrolment = await seedFileEnrolment(t.db, org);
    const content = {
      kind: 'video',
      completionRule: 'watched_share',
      completionPercent: 50,
    } as const;
    const result = await updateCourse(t.db, actor, enrolment.courseId, { content });
    expect(result).toMatchObject({
      status: 'updated',
      course: { videoId: enrolment.videoId, completionPercent: 50, durationSeconds: 600 },
    });
  });

  it('refuses to keep a file the course does not have', async () => {
    const courseId = await seedCourse(t.db, org, VIDEO_CONTENT);
    const content = {
      kind: 'video',
      completionRule: 'watched_share',
      completionPercent: 50,
    } as const;
    expect(await updateCourse(t.db, actor, courseId, { content })).toEqual({
      status: 'no_file',
    });
  });

  it('lets the file go for an address, and records it', async () => {
    const enrolment = await seedFileEnrolment(t.db, org);
    const content = {
      kind: 'video',
      contentUrl: 'https://example.test/new.mp4',
      completionRule: 'watched_share',
      completionPercent: 90,
      durationSeconds: 60,
    } as const;
    const result = await updateCourse(t.db, actor, enrolment.courseId, { content });
    expect(result).toMatchObject({
      status: 'updated',
      course: { videoId: null, durationSeconds: 60 },
    });
    const events = await t.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.targetId, enrolment.courseId));
    expect(events.map((e) => [e.action, e.details])).toEqual([
      ['course.video_detached', { videoId: enrolment.videoId }],
      ['course.updated', { changed: ['content'] }],
    ]);
  });
});
