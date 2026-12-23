import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COACH_CONTENT, seedCourse, seedEnrolment } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { seedModule } from '../../__tests__/module-seeds.js';
import { expire, MiB, PART, seedVideo } from '../../__tests__/video-seeds.js';
import { type AuditActor } from '../../audit.js';
import { launchCourse } from '../../courses/launch.js';
import * as schema from '../../schema.js';
import { partBytes, partCountOf } from '../parts.js';
import {
  claimCompletion,
  endVideoUpload,
  findVideoUpload,
  leasePart,
  listVideoUploads,
  reopenUpload,
  startVideoUpload,
  type UploadLimits,
} from '../uploads.js';

const { auditEvents, videos } = schema;

const LIMITS: UploadLimits = {
  maxBytes: 100 * MiB,
  partSize: PART,
  openPerCourse: 2,
  openPerOrganisation: 100,
};
const FEW = { ...LIMITS, openPerOrganisation: 4 };

let t: OpenTestDb;
let org: string;
let actor: AuditActor;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  actor = { id: await seedPerson(t.db, org), organisationId: org, requestId: 'req-v' };
});

afterAll(async () => {
  await t.close();
});

const unpublished = () =>
  seedCourse(t.db, org, { published: false, kind: null, contentUrl: null, completionRule: null });

async function started(courseId: string, byteSize = 20 * MiB, by = actor, limits = LIMITS) {
  const result = await startVideoUpload(
    t.db,
    by,
    { courseId, fileName: 'a.mp4', byteSize },
    limits,
  );
  if (result.status !== 'started') {
    throw new Error(result.status);
  }
  return result.video;
}

const auditOf = (targetId: string) =>
  t.db.select().from(auditEvents).where(eq(auditEvents.targetId, targetId));

describe('starting an upload', () => {
  it('writes an open row with a key of its own and records who started it', async () => {
    const courseId = await unpublished();
    const video = await started(courseId);
    expect(video).toMatchObject({
      state: 'uploading',
      courseId,
      uploadedBy: actor.id,
      storageKey: `videos/${org}/${video.id}`,
      partSize: PART,
      contentType: null,
    });
    const [event] = await auditOf(video.id);
    expect(event).toMatchObject({
      action: 'video_upload.started',
      targetType: 'video',
      details: {},
      requestId: 'req-v',
    });
  });

  it('refuses a file over the limit', async () => {
    const courseId = await unpublished();
    const upload = { courseId, fileName: 'a.mp4', byteSize: LIMITS.maxBytes + 1 };
    expect(await startVideoUpload(t.db, actor, upload, LIMITS)).toEqual({ status: 'too_large' });
  });

  it('refuses a course of another organisation as not there', async () => {
    const otherOrg = await seedOrganisation(t.db);
    const courseId = await seedCourse(t.db, otherOrg);
    const upload = { courseId, fileName: 'a.mp4', byteSize: 1 };
    expect(await startVideoUpload(t.db, actor, upload, LIMITS)).toEqual({ status: 'not_found' });
  });

  it('refuses a course made of modules, and writes no row for it', async () => {
    const courseId = await unpublished();
    await seedModule(t.db, { organisationId: org, courseId });
    const upload = { courseId, fileName: 'a.mp4', byteSize: 1 };
    expect(await startVideoUpload(t.db, actor, upload, LIMITS)).toEqual({ status: 'has_modules' });
    expect(await t.db.select().from(videos).where(eq(videos.courseId, courseId))).toEqual([]);
  });

  it.each([
    ['link', {}],
    ['coach', COACH_CONTENT],
  ])(
    'refuses a %s course someone has started, and takes one nobody has',
    async (_kind, content) => {
      const enrolment = await seedEnrolment(t.db, org, content);
      await launchCourse(t.db, enrolment);
      const upload = { courseId: enrolment.courseId, fileName: 'a.mp4', byteSize: 1 };
      expect(await startVideoUpload(t.db, actor, upload, LIMITS)).toEqual({
        status: 'kind_in_use',
      });
      expect((await started(await seedCourse(t.db, org, content))).state).toBe('uploading');
    },
  );

  it('allows a few open uploads per course and per organisation', async () => {
    const orgId = await seedOrganisation(t.db);
    const by = { ...actor, id: await seedPerson(t.db, orgId), organisationId: orgId };
    const course = (n: number) => seedCourse(t.db, orgId, { title: `c${n}` });
    const [one, two, three] = [await course(1), await course(2), await course(3)];
    await started(one, 1, by, FEW);
    await started(one, 1, by, FEW);
    const third = { courseId: one, fileName: 'a.mp4', byteSize: 1 };
    expect(await startVideoUpload(t.db, by, third, FEW)).toEqual({ status: 'too_many_uploads' });
    await started(two, 1, by, FEW);
    await started(two, 1, by, FEW);
    const fifth = { courseId: three, fileName: 'a.mp4', byteSize: 1 };
    expect(await startVideoUpload(t.db, by, fifth, FEW)).toEqual({ status: 'too_many_uploads' });
  });
});

it('lists what is open for a course, and nothing of another organisation', async () => {
  const courseId = await unpublished();
  const first = await started(courseId);
  const second = await started(courseId);
  const stale = await seedVideo(t.db, org, courseId);
  await expire(t.db, stale.id);
  await seedVideo(t.db, org, courseId, { state: 'deleting' });
  const ids = (await listVideoUploads(t.db, org, courseId)).map(({ id }) => id);
  expect(ids).toEqual([first.id, second.id]);
  expect(await listVideoUploads(t.db, await seedOrganisation(t.db), courseId)).toEqual([]);
});

describe('parts', () => {
  it('are the part size, the last one the remainder', () => {
    const video = { byteSize: 2 * PART + 3, partSize: PART };
    expect(partCountOf(video)).toBe(3);
    expect([1, 2, 3].map((n) => partBytes(video, n))).toEqual([PART, PART, 3]);
    expect(partCountOf({ byteSize: PART, partSize: PART })).toBe(1);
  });

  it('each start the wait for the next part again', async () => {
    const video = await started(await unpublished());
    await t.db
      .update(videos)
      .set({ expiresAt: new Date(Date.now() + 60_000) })
      .where(eq(videos.id, video.id));
    const leased = await leasePart(t.db, org, video.id);
    expect(leased!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 23 * 3600_000);
  });

  it('are refused once the upload has run out, is completing, or is of another organisation', async () => {
    const expired = await started(await unpublished());
    await expire(t.db, expired.id);
    expect(await leasePart(t.db, org, expired.id)).toBeUndefined();
    expect(await findVideoUpload(t.db, org, expired.id)).toBeUndefined();
    const completing = await started(await unpublished());
    await claimCompletion(t.db, org, completing.id);
    expect(await leasePart(t.db, org, completing.id)).toBeUndefined();
    const open = await started(await unpublished());
    expect(await leasePart(t.db, await seedOrganisation(t.db), open.id)).toBeUndefined();
  });
});

describe('completing and ending', () => {
  it('are not for another organisation, which does not see the upload either', async () => {
    const { id } = await started(await unpublished());
    const elsewhere = { ...actor, organisationId: await seedOrganisation(t.db) };
    expect(await findVideoUpload(t.db, elsewhere.organisationId, id)).toBeUndefined();
    expect(await claimCompletion(t.db, elsewhere.organisationId, id)).toBeUndefined();
    expect(await endVideoUpload(t.db, elsewhere, id, { cancelled: true })).toBe(false);
    expect(await findVideoUpload(t.db, org, id)).toMatchObject({ state: 'uploading' });
  });

  it('lets one caller complete', async () => {
    const video = await started(await unpublished());
    const [first, second] = await Promise.all([
      claimCompletion(t.db, org, video.id),
      claimCompletion(t.db, org, video.id),
    ]);
    expect([first, second].filter(Boolean)).toHaveLength(1);
    expect((await findVideoUpload(t.db, org, video.id))?.state).toBe('completing');
  });

  it('can be reopened after completing failed, and only then', async () => {
    const { id } = await started(await unpublished());
    await claimCompletion(t.db, org, id);
    await expire(t.db, id);
    await reopenUpload(t.db, id);
    expect(await leasePart(t.db, org, id)).toMatchObject({ state: 'uploading' });
    await endVideoUpload(t.db, actor, id, { cancelled: true });
    await reopenUpload(t.db, id);
    expect(await findVideoUpload(t.db, org, id)).toBeUndefined();
  });

  it('is claimed again ten minutes on, when whoever was completing it has stopped', async () => {
    const { id } = await started(await unpublished());
    const claimedAgo = (minutes: number) =>
      t.db
        .update(videos)
        .set({ expiresAt: sql`now() + interval '24 hours' - make_interval(mins => ${minutes})` })
        .where(eq(videos.id, id));
    await claimCompletion(t.db, org, id);
    await claimedAgo(9);
    expect(await claimCompletion(t.db, org, id)).toBeUndefined();
    await claimedAgo(11);
    expect(await claimCompletion(t.db, org, id)).toMatchObject({ state: 'completing' });
  });

  it('cannot be cancelled while it is being completed', async () => {
    const { id } = await started(await unpublished());
    await claimCompletion(t.db, org, id);
    expect(await endVideoUpload(t.db, actor, id, { cancelled: true })).toBe(false);
    expect(await findVideoUpload(t.db, org, id)).toMatchObject({ state: 'completing' });
  });

  it('hands a cancelled upload to the sweep and records it', async () => {
    const video = await started(await unpublished());
    expect(await endVideoUpload(t.db, actor, video.id, { cancelled: true })).toBe(true);
    expect(await endVideoUpload(t.db, actor, video.id, { cancelled: true })).toBe(false);
    const [row] = await t.db.select().from(videos).where(eq(videos.id, video.id));
    expect(row.state).toBe('deleting');
    expect((await auditOf(video.id)).map((e) => e.action)).toEqual([
      'video_upload.started',
      'video_upload.cancelled',
    ]);
  });

  it('records why a file was refused, by a name from the list only', async () => {
    const video = await started(await unpublished());
    await claimCompletion(t.db, org, video.id);
    await endVideoUpload(t.db, actor, video.id, { refused: 'codec' });
    const events = await auditOf(video.id);
    expect(events[1]).toMatchObject({
      action: 'video_upload.refused',
      details: { reason: 'codec' },
    });
    const other = await started(await unpublished());
    await claimCompletion(t.db, org, other.id);
    const made = endVideoUpload(t.db, actor, other.id, { refused: 'my secret' as never });
    await expect(made).rejects.toThrow('not one of the allowed names');
  });
});
