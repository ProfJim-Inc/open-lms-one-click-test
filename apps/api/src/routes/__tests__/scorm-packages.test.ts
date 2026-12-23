import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditEventsPage, Course, ErrorBody } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedCourse, seedEnrolment, seedScormPackage } from '@open-lms/db/testing';
import { openWorld } from '../../__tests__/world.js';
import {
  commit,
  newCourse,
  openPlayerWorld,
  packageZip,
  play,
  playable,
  type PlayerWorld,
  sessionOf,
  SETTINGS,
  upload,
} from '../../scorm/__tests__/player-world.js';
import { manifest2004 } from '../../scorm/package/__tests__/packages.js';
import { fakeS3 } from '../../storage/__tests__/fake-s3.js';
import { s3Store } from '../../storage/s3-store.js';

const NO_CONTENT = { kind: null, contentUrl: null, completionRule: null };

let w: PlayerWorld;
beforeAll(async () => {
  w = await openPlayerWorld();
});
afterAll(() => w.close());

const errorOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error;
const at = (courseId: string) => `/courses/${courseId}/scorm-package`;
const keysOf = (courseId: string) =>
  [...w.store.objects.keys()].filter((k) => k.includes(courseId));

describe('uploading a SCORM package', () => {
  it('makes the course a SCORM course that can be published', async () => {
    const courseId = await newCourse(w);
    const res = await w.author.upload(at(courseId), packageZip());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      courseId,
      version: 1,
      scormVersion: '1.2',
      title: 'Fire safety basics',
      fileCount: 3,
    });
    const course = Course.parse((await w.author.call('get', `/courses/${courseId}`)).body);
    expect(course.content).toEqual({ kind: 'scorm' });
    const published = await w.author.call('post', `/courses/${courseId}/publish`);
    expect(published.status).toBe(200);
  });

  it('takes a SCORM 2004 package the same way', async () => {
    const courseId = await newCourse(w);
    const added = await upload(w, courseId, packageZip([], manifest2004()));
    expect(added).toMatchObject({ scormVersion: '2004', title: 'Ladders' });
  });

  it('gives each upload the next version, and keeps the files of the one before', async () => {
    const courseId = await newCourse(w);
    await upload(w, courseId);
    const second = await upload(w, courseId, packageZip([{ name: 'new.html', data: 'new' }]));
    expect(second).toMatchObject({ version: 2, fileCount: 4 });
    expect(keysOf(courseId)).toHaveLength(7);
  });

  it('is on record: who, which course and which version, and no title or file name', async () => {
    const courseId = await newCourse(w);
    await upload(w, courseId);
    const admin = await w.actor(['it_admin']);
    const res = await admin.call('get', '/audit-events?action=course.scorm_package_added');
    const event = AuditEventsPage.parse(res.body).items.find((e) => e.subject.id === courseId);
    expect(event).toMatchObject({
      actor: { id: w.author.id },
      subject: { type: 'course', name: 'Fire safety' },
      details: { version: '1', scormVersion: '1.2' },
    });
  });

  it('says which rule refused a package, logs it, and keeps nothing', async () => {
    const courseId = await newCourse(w);
    const res = await w.author.upload(at(courseId), packageZip([{ name: '../up.js', data: 'x' }]));
    expect(res.status).toBe(422);
    expect(errorOf(res)).toMatchObject({
      code: 'package_refused',
      details: [{ path: 'unsafe_path' }],
    });
    expect(keysOf(courseId)).toEqual([]);
    expect(w.logLines()).toContainEqual(
      expect.objectContaining({ msg: 'scorm package refused', courseId, code: 'unsafe_path' }),
    );
    const course = Course.parse((await w.author.call('get', `/courses/${courseId}`)).body);
    expect(course.content).toBeNull();
  });

  it('says that storage may be full, logs why in one line, and keeps nothing', async () => {
    const s3 = await fakeS3('lms');
    s3.refuses = 500;
    const full = s3Store({ endpoint: s3.endpoint, bucket: 'lms', region: 'x', anonymous: true });
    const off = await openWorld({ scorm: { store: full, settings: SETTINGS } });
    try {
      const author = await off.actor(['author']);
      const { id } = Course.parse((await author.call('post', '/courses', { title: 'Full' })).body);
      const res = await author.upload(at(id), packageZip());
      expect(res.status).toBe(503);
      expect(errorOf(res)).toMatchObject({
        code: 'storage_unavailable',
        message: expect.stringContaining('may be full') as string,
      });
      expect(off.logLines()).toContainEqual(
        expect.objectContaining({
          level: 50,
          code: 'storage_unavailable',
          error: expect.stringContaining('check the free disk space <- InternalError') as string,
        }),
      );
      const course = Course.parse((await author.call('get', `/courses/${id}`)).body);
      expect(course.content).toBeNull();
    } finally {
      await off.close();
      await s3.close();
    }
  });

  it('is refused on a course people started as another kind, and removes the files', async () => {
    const courseId = await seedCourse(w.db, w.org);
    const { learner } = await playable(w);
    const enrolled = await w.actor(['admin']);
    await enrolled.call('put', `/courses/${courseId}/enrolments/${learner.id}`);
    await learner.call('post', `/me/courses/${courseId}/launch`);
    const res = await w.author.upload(at(courseId), packageZip());
    expect(res.status).toBe(409);
    expect(keysOf(courseId)).toEqual([]);
  });

  it('is only for those who manage courses, in their own organisation, as a zip', async () => {
    const courseId = await newCourse(w);
    const learner = await w.actor();
    expect((await learner.upload(at(courseId), packageZip())).status).toBe(403);
    const elsewhere = await w.actor(['author'], w.otherOrg);
    expect((await elsewhere.upload(at(courseId), packageZip())).status).toBe(404);
    const text = await w.author.upload(at(courseId), packageZip(), 'text/plain');
    expect(text.status).toBe(400);
    expect(keysOf(courseId)).toEqual([]);
  });
});

describe('a server without a content origin', () => {
  it('answers 503 to an upload and to a launch, and starts no attempt', async () => {
    const off = await openWorld();
    try {
      const author = await off.actor(['author']);
      const course = await author.call('post', '/courses', { title: 'Later' });
      const { id } = Course.parse(course.body);
      expect(errorOf(await author.upload(at(id), packageZip())).code).toBe('content_unavailable');

      const enrolment = await seedEnrolment(off.db, off.org, { ...NO_CONTENT, published: false });
      await seedScormPackage(off.db, off.org, enrolment.courseId);
      await author.call('post', `/courses/${enrolment.courseId}/publish`);
      const learner = await off.actor();
      const manager = await off.actor(['admin']);
      await manager.call('put', `/courses/${enrolment.courseId}/enrolments/${learner.id}`);
      const launch = await learner.call('post', `/me/courses/${enrolment.courseId}/launch`);
      expect(errorOf(launch).code).toBe('content_unavailable');
      expect(await off.db.$count(schema.attempts)).toBe(0);
    } finally {
      await off.close();
    }
  });
});

describe('a host name for each package', () => {
  let each: PlayerWorld;
  beforeAll(async () => {
    each = await openPlayerWorld({ ...SETTINGS, origin: 'https://*.content.example.test' });
  });
  afterAll(() => each.close());

  it('plays each package from its own', async () => {
    const course = await playable(each);
    const first = await play(course);
    const { id } = await upload(each, course.courseId);
    const second = await play(course);
    expect(second.host).toBe(`${id}.content.example.test`);
    expect(first.host).toMatch(/^[0-9a-f-]{36}\.content\.example\.test$/);
    expect(first.host).not.toBe(second.host);
  });

  it('answers a launch on its own package’s only, so no script runs on another’s', async () => {
    const mine = await play(await playable(each));
    const theirs = await play(await playable(each));
    const file = (host: string) =>
      request(each.content).get(`${mine.path}f/index.html`).set('host', host);
    expect((await file(mine.host)).status).toBe(200);
    expect((await sessionOf(each, mine)).status).toBe(200);
    for (const host of [theirs.host, 'content.example.test', '127.0.0.1']) {
      expect((await file(host)).status).toBe(404);
      expect((await sessionOf(each, { ...mine, host })).status).toBe(404);
      expect((await commit(each, { ...mine, host }, 0, {})).status).toBe(404);
    }
  });
});
