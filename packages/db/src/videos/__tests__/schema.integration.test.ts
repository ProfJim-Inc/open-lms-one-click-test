import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse, VIDEO_CONTENT } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { READY, seedCourseFile, seedVideo } from '../../__tests__/video-seeds.js';
import * as schema from '../../schema.js';

const { courses, videos } = schema;

let t: OpenTestDb;
let org: string;
let other: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  other = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const setCourse = (id: string, values: Partial<typeof courses.$inferInsert>) =>
  t.db.update(courses).set(values).where(eq(courses.id, id));

describe('a course whose video is an uploaded file', () => {
  it('has a file and no address', async () => {
    const courseId = await seedCourse(t.db, org, { ...VIDEO_CONTENT, published: false });
    const video = await seedCourseFile(t.db, org, courseId);
    const [course] = await t.db.select().from(courses).where(eq(courses.id, courseId));
    expect(course).toMatchObject({ kind: 'video', contentUrl: null, videoId: video.id });
  });

  it('cannot have an address as well', async () => {
    const courseId = await seedCourse(t.db, org, VIDEO_CONTENT);
    const video = await seedVideo(t.db, org, courseId, READY);
    expect(await sqlStateOf(setCourse(courseId, { videoId: video.id }))).toBe(SQLSTATE.check);
  });

  it('cannot be a link', async () => {
    const courseId = await seedCourse(t.db, org);
    const video = await seedVideo(t.db, org, courseId, READY);
    const change = setCourse(courseId, { videoId: video.id, contentUrl: null });
    expect(await sqlStateOf(change)).toBe(SQLSTATE.check);
  });

  it('cannot play a file of another organisation', async () => {
    const courseId = await seedCourse(t.db, org, VIDEO_CONTENT);
    const video = await seedVideo(t.db, other, null, READY);
    const change = setCourse(courseId, { videoId: video.id, contentUrl: null });
    expect(await sqlStateOf(change)).toBe(SQLSTATE.foreignKey);
  });

  it('keeps its file from being deleted while it plays it', async () => {
    const courseId = await seedCourse(t.db, org, { ...VIDEO_CONTENT, published: false });
    const video = await seedCourseFile(t.db, org, courseId);
    const remove = t.db.delete(videos).where(eq(videos.id, video.id));
    expect(await sqlStateOf(remove)).toBe(SQLSTATE.foreignKey);
  });

  it('leaves the file row behind, without a course, when the course goes', async () => {
    const courseId = await seedCourse(t.db, org, { ...VIDEO_CONTENT, published: false });
    const video = await seedVideo(t.db, org, courseId, READY);
    await t.db.delete(courses).where(eq(courses.id, courseId));
    const [row] = await t.db.select().from(videos).where(eq(videos.id, video.id));
    expect(row.courseId).toBeNull();
  });
});

describe('a video row', () => {
  it.each([
    ['ready without a type', { ...READY, contentType: null }],
    ['ready without a length', { ...READY, durationSeconds: null }],
    ['ready without a time', { ...READY, readyAt: null }],
    ['a length over a day', { durationSeconds: 86_401 }],
    ['a part smaller than S3 allows', { partSize: 5 * 1024 * 1024 - 1 }],
    ['an empty file', { byteSize: 0 }],
    ['an empty name', { fileName: '' }],
    ['a type outside the list', { contentType: 'video/quicktime' }],
    ['a state outside the list', { state: 'gone' }],
  ])('refuses %s', async (_, values) => {
    const insert = seedVideo(t.db, org, null, values as never);
    expect(await sqlStateOf(insert)).toBe(SQLSTATE.check);
  });

  it('has one storage key for one row', async () => {
    const first = await seedVideo(t.db, org, null);
    const copy = seedVideo(t.db, org, null, { storageKey: first.storageKey });
    expect(await sqlStateOf(copy)).toBe(SQLSTATE.unique);
  });
});
