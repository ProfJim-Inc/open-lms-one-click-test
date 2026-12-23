import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditEventsPage, Cmi5Package, Course, ErrorBody } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedCmi5Package, seedCourse, seedEnrolment } from '@open-lms/db/testing';
import { openWorld } from '../../__tests__/world.js';
import {
  cmi5Zip,
  courseXml,
  openCourse,
  seat,
  uploadCmi5,
} from '../../cmi5/__tests__/cmi5-world.js';
import {
  newCourse,
  openPlayerWorld,
  packageZip,
  type PlayerWorld,
  SETTINGS,
} from '../../scorm/__tests__/player-world.js';

let w: PlayerWorld;
beforeAll(async () => {
  w = await openPlayerWorld();
});
afterAll(() => w.close());

const errorOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error;
const keysOf = (courseId: string) =>
  [...w.store.objects.keys()].filter((key) => key.includes(courseId));

describe('uploading a cmi5 package', () => {
  it('makes the course a cmi5 course that can be published, and is on record', async () => {
    const courseId = await newCourse(w);
    const res = await uploadCmi5(w, courseId);
    expect(res.status).toBe(201);
    expect(Cmi5Package.parse(res.body)).toMatchObject({
      courseId,
      version: 1,
      title: 'Ladder safety',
      fileCount: 2,
      warnings: [],
    });
    expect(keysOf(courseId).every((key) => key.startsWith(`cmi5/${w.org}/`))).toBe(true);
    const course = Course.parse((await w.author.call('get', `/courses/${courseId}`)).body);
    expect(course.content).toEqual({ kind: 'cmi5' });
    expect((await w.author.call('post', `/courses/${courseId}/publish`)).status).toBe(200);
    const admin = await w.actor(['it_admin']);
    const events = await admin.call('get', '/audit-events?action=course.cmi5_package_added');
    const event = AuditEventsPage.parse(events.body).items.find((e) => e.subject.id === courseId);
    expect(event).toMatchObject({ actor: { id: w.author.id }, details: { version: '1' } });
  });

  it('says which rule refused a package, and keeps nothing of it', async () => {
    const courseId = await newCourse(w);
    const res = await uploadCmi5(w, courseId, cmi5Zip(courseXml({}, {})));
    expect(res.status).toBe(422);
    expect(errorOf(res).details).toMatchObject([{ path: 'multi_au_unsupported' }]);
    expect(errorOf(await uploadCmi5(w, courseId, packageZip())).code).toBe('package_refused');
    expect(keysOf(courseId)).toEqual([]);
  });

  it('is refused on a course people started as another kind', async () => {
    const courseId = await seedCourse(w.db, w.org);
    const learner = await w.actor();
    await w.db
      .insert(schema.enrolments)
      .values({ organisationId: w.org, userId: learner.id, courseId });
    await learner.call('post', `/me/courses/${courseId}/launch`);
    expect((await uploadCmi5(w, courseId)).status).toBe(409);
    expect(keysOf(courseId)).toEqual([]);
  });

  it('is only for those who manage courses, in their own organisation', async () => {
    const courseId = await newCourse(w);
    const path = `/courses/${courseId}/cmi5-package`;
    expect((await (await w.actor()).upload(path, cmi5Zip())).status).toBe(403);
    const elsewhere = await w.actor(['author'], w.otherOrg);
    expect((await elsewhere.upload(path, cmi5Zip())).status).toBe(404);
  });
});

it('answers 503 to an upload and to a launch where no content origin is set up', async () => {
  const off = await openWorld();
  try {
    const enrolment = await seedEnrolment(off.db, off.org, {
      kind: null,
      contentUrl: null,
      completionRule: null,
      published: false,
    });
    const { courseId } = enrolment;
    await seedCmi5Package(off.db, off.org, courseId);
    const author = await off.actor(['admin']);
    await author.call('post', `/courses/${courseId}/publish`);
    const upload = await author.upload(`/courses/${courseId}/cmi5-package`, cmi5Zip());
    expect(errorOf(upload).code).toBe('content_unavailable');
    const learner = await off.actor();
    await author.call('put', `/courses/${courseId}/enrolments/${learner.id}`);
    const launch = await learner.call('post', `/me/courses/${courseId}/launch`);
    expect(errorOf(launch).code).toBe('content_unavailable');
    expect(await off.db.$count(schema.attempts)).toBe(0);
  } finally {
    await off.close();
  }
});

it('plays each package from a host name of its own', async () => {
  const each = await openPlayerWorld({ ...SETTINGS, origin: 'https://*.content.example.test' });
  try {
    const opened = await openCourse(await seat(each));
    const other = await openCourse(await seat(each));
    const page = (host: string) => request(each.content).get(opened.url.pathname).set('host', host);
    expect((await page(opened.url.hostname)).status).toBe(200);
    expect((await page(other.url.hostname)).status).toBe(404);
    const host = /^[0-9a-f-]{36}\.content\.example\.test$/;
    expect(opened.url.hostname).toMatch(host);
    expect(new URL(opened.named('endpoint')).hostname).toBe(opened.url.hostname);
    expect(new URL(opened.named('fetch')).hostname).toBe(opened.url.hostname);
  } finally {
    await each.close();
  }
});
