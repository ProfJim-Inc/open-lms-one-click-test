import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { seedCmi5Package } from '../../__tests__/cmi5-seeds.js';
import { seedCourse, seedEnrolment } from '../../__tests__/course-seeds.js';
import { launchScorm, newPackage, seedScormPackage } from '../../__tests__/scorm-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { seedCourseFile, seedFileEnrolment, seedVideo } from '../../__tests__/video-seeds.js';
import { type AuditActor } from '../../audit.js';
import { launchCourse } from '../../courses/launch.js';
import { addScormPackage } from '../../courses/scorm/index.js';
import * as schema from '../../schema.js';
import { attachVideo } from '../attach.js';

const { auditEvents, courses } = schema;
const PROBED = { contentType: 'video/mp4', codecs: 'avc1.64001f', durationSeconds: 300 } as const;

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

it('lets the uploaded video go for a SCORM package, and records both', async () => {
  const courseId = await seedCourse(t.db, org);
  const file = await seedCourseFile(t.db, org, courseId);
  expect(await addScormPackage(t.db, actor, newPackage(courseId))).toMatchObject({
    status: 'added',
    course: { kind: 'scorm', videoId: null, durationSeconds: null, completionPercent: null },
  });
  const events = await t.db.select().from(auditEvents).where(eq(auditEvents.targetId, courseId));
  expect(events.map((event) => [event.action, event.details])).toEqual([
    ['course.video_detached', { videoId: file.id }],
    ['course.scorm_package_added', { version: '1', scormVersion: '1.2' }],
  ]);
});

it('lets the uploaded video go for a cmi5 package, and records who did it', async () => {
  const courseId = await seedCourse(t.db, org);
  const file = await seedCourseFile(t.db, org, courseId);
  await seedCmi5Package(t.db, org, courseId);
  const [course] = await t.db.select().from(courses).where(eq(courses.id, courseId));
  expect(course).toMatchObject({ kind: 'cmi5', videoId: null, durationSeconds: null });
  const events = await t.db.select().from(auditEvents).where(eq(auditEvents.targetId, courseId));
  expect(events.map((event) => [event.action, event.details])).toEqual([
    ['course.video_detached', { videoId: file.id }],
    ['course.cmi5_package_added', { version: '1' }],
  ]);
});

it('keeps the uploaded video of a course people have started', async () => {
  const enrolment = await seedFileEnrolment(t.db, org);
  await launchCourse(t.db, enrolment);
  const { courseId, videoId } = enrolment;
  expect(await addScormPackage(t.db, actor, newPackage(courseId))).toEqual({
    status: 'kind_in_use',
  });
  const [course] = await t.db.select().from(courses).where(eq(courses.id, courseId));
  expect(course).toMatchObject({ kind: 'video', videoId });
});

it('turns a SCORM course into a video only while nobody has started it', async () => {
  const courseId = await seedCourse(t.db, org);
  await seedScormPackage(t.db, org, courseId);
  const video = await seedVideo(t.db, org, courseId, { state: 'completing' });
  expect(await attachVideo(t.db, actor, video.id, PROBED)).toMatchObject({
    status: 'attached',
    course: { kind: 'video', videoId: video.id, completionRule: 'watched_share' },
  });

  const started = await seedEnrolment(t.db, org);
  await seedScormPackage(t.db, org, started.courseId);
  await launchScorm(t.db, started);
  const late = await seedVideo(t.db, org, started.courseId, { state: 'completing' });
  expect(await attachVideo(t.db, actor, late.id, PROBED)).toEqual({ status: 'kind_in_use' });
});
