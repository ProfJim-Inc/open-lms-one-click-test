import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, type Role } from '@open-lms/contracts';
import { type Database } from '@open-lms/db';
import { createLogger } from '@open-lms/logger';
import { captureLogs } from '@open-lms/logger/testing';
import { PERSON, signedInAs } from '../../__tests__/test-app.js';
import { openWorld, type World } from '../../__tests__/world.js';
import { createApp } from '../../app.js';
import { overUnits, type RouteInfo } from '../../http/route.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';

const OVER_UNITS = overUnits('progress.read');

// Adding a route, or changing who may call one, means changing this list on purpose.
const EXPECTED: [RouteInfo['method'], string, RouteInfo['access']][] = [
  ['post', '/courses', 'courses.manage'],
  ['get', '/courses', 'courses.manage'],
  ['get', '/courses/:courseId', 'courses.manage'],
  ['patch', '/courses/:courseId', 'courses.manage'],
  ['post', '/courses/:courseId/publish', 'courses.manage'],
  ['post', '/courses/:courseId/unpublish', 'courses.manage'],
  ['delete', '/courses/:courseId', 'courses.manage'],
  ['get', '/courses/:courseId/modules', 'courses.manage'],
  ['put', '/courses/:courseId/modules', 'courses.manage'],
  ['put', '/courses/:courseId/enrolments/:userId', 'enrolments.manage'],
  ['delete', '/courses/:courseId/enrolments/:userId', 'enrolments.manage'],
  ['put', '/courses/:courseId/scorm-package', 'courses.manage'],
  ['post', '/courses/:courseId/modules/:moduleId/scorm-package', 'courses.manage'],
  ['put', '/courses/:courseId/items/:itemId/scorm-package', 'courses.manage'],
  ['put', '/courses/:courseId/cmi5-package', 'courses.manage'],
  ['post', '/courses/:courseId/modules/:moduleId/cmi5-package', 'courses.manage'],
  ['put', '/courses/:courseId/items/:itemId/cmi5-package', 'courses.manage'],
  ['get', '/me/courses', 'signed-in'],
  ['get', '/me/courses/:courseId', 'signed-in'],
  ['get', '/me/courses/:courseId/outline', 'signed-in'],
  ['post', '/me/courses/:courseId/launch', 'signed-in'],
  ['post', '/me/courses/:courseId/items/:itemId/launch', 'signed-in'],
  ['post', '/me/attempts/:attemptId/progress', 'signed-in'],
  ['post', '/me/attempts/:attemptId/complete', 'signed-in'],
  ['get', '/progress/courses', OVER_UNITS],
  ['get', '/progress/courses/:courseId/learners', OVER_UNITS],
  ['get', '/progress/people/:id/courses', OVER_UNITS],
  ['get', '/progress/summary', OVER_UNITS],
  ['get', '/progress/units', OVER_UNITS],
  ['get', '/courses/:courseId/enrolment-rules', 'enrolments.manage'],
  ['post', '/courses/:courseId/enrolment-rules/dry-run', 'enrolments.manage'],
  ['post', '/courses/:courseId/enrolment-rules', 'enrolments.manage'],
  ['delete', '/courses/:courseId/enrolment-rules/:ruleId', 'enrolments.manage'],
  ['post', '/learning-paths', 'courses.manage'],
  ['get', '/learning-paths', 'courses.manage'],
  ['get', '/learning-paths/:pathId', 'courses.manage'],
  ['patch', '/learning-paths/:pathId', 'courses.manage'],
  ['delete', '/learning-paths/:pathId', 'courses.manage'],
  ['put', '/learning-paths/:pathId/courses', 'courses.manage'],
  ['get', '/learning-paths/:pathId/assignments', 'enrolments.manage'],
  ['post', '/learning-paths/:pathId/assignments', 'enrolments.manage'],
  ['patch', '/learning-paths/:pathId/assignments/:assignmentId', 'enrolments.manage'],
  ['delete', '/learning-paths/:pathId/assignments/:assignmentId', 'enrolments.manage'],
  ['get', '/me/learning-paths', 'signed-in'],
  ['get', '/me/learning-paths/:pathId', 'signed-in'],
  ['get', '/progress/learning-paths', OVER_UNITS],
  ['get', '/progress/learning-paths/:pathId', OVER_UNITS],
  ['get', '/progress/learning-paths/:pathId/learners', OVER_UNITS],
  ['post', '/courses/:courseId/video-uploads', 'courses.manage'],
  ['get', '/courses/:courseId/video-uploads', 'courses.manage'],
  ['get', '/video-uploads/:uploadId', 'courses.manage'],
  ['put', '/video-uploads/:uploadId/parts/:partNumber', 'courses.manage'],
  ['post', '/video-uploads/:uploadId/complete', 'courses.manage'],
  ['delete', '/video-uploads/:uploadId', 'courses.manage'],
  ['post', '/me/attempts/:attemptId/playback', 'signed-in'],
];

const OURS =
  /^\/(courses|learning-paths|video-uploads|me\/(courses|learning-paths|attempts)|progress)(\/|$)/;
const concrete = (path: string) => path.replace(/:\w+/g, ID);

let w: World;
let declared: RouteInfo[];

beforeAll(async () => {
  w = await openWorld();
  declared = (w.server.locals.routes as RouteInfo[]).filter((route) => OURS.test(route.path));
});

afterAll(async () => {
  await w.close();
});

describe('the course, enrolment, learning path, learning and progress routes', () => {
  it('are exactly these, each with this access rule', () => {
    expect(declared.map((r) => [r.method, r.path, r.access])).toEqual(EXPECTED);
  });

  it.each(EXPECTED)('%s %s asks to sign in when there is no token', async (method, path) => {
    const res = await request(w.server)[method](concrete(path));
    expect(res.status).toBe(401);
    expect(ErrorBody.parse(res.body).error.code).toBe('unauthenticated');
  });

  const needsPermission = EXPECTED.filter(([, , access]) => access !== 'signed-in');

  it.each(needsPermission)('%s %s is closed to a person with no role', async (method, path) => {
    const learner = await w.actor();
    const res = await learner.call(method, concrete(path));
    expect(res.status).toBe(403);
    expect(ErrorBody.parse(res.body).error.code).toBe('forbidden');
  });

  // Each role is tried on the routes its permissions do not cover.
  const outsiders: [Role, RouteInfo['access'][]][] = [
    ['author', ['enrolments.manage', OVER_UNITS]],
    ['manager', ['courses.manage', 'enrolments.manage']],
    ['auditor', ['courses.manage', 'enrolments.manage']],
  ];

  it.each(outsiders)('a %s is refused where the role gives no permission', async (role, closed) => {
    const person = await w.actor([role]);
    for (const [method, path, access] of EXPECTED) {
      if (closed.includes(access)) {
        const res = await person.call(method, concrete(path));
        expect([method, path, res.status]).toEqual([method, path, 403]);
      }
    }
  });

  it('are declared the same without a database, and answer 500 there', async () => {
    const app = createApp({ authenticate: signedInAs(PERSON) });
    const routes = (app.locals.routes as RouteInfo[]).filter((route) => OURS.test(route.path));
    const res = await request(app).get('/me/courses');

    expect(routes.map((r) => [r.method, r.path, r.access])).toEqual(EXPECTED);
    expect(res.status).toBe(500);
    expect(ErrorBody.parse(res.body).error.code).toBe('internal');
  });
});

describe('what a refused request says', () => {
  it('never holds the database’s words or an email', async () => {
    const admin = await w.actor(['admin']);
    const responses = await Promise.all([
      admin.call('get', `/courses/${ID}`),
      admin.call('put', `/courses/${ID}/enrolments/${ID}`),
      admin.call('post', `/me/courses/${ID}/launch`),
      admin.call('get', `/me/courses/${ID}/outline`),
      admin.call('post', `/me/courses/${ID}/items/${ID}/launch`),
      admin.call('post', `/me/attempts/${ID}/complete`),
      admin.call('get', '/courses?cursor=AAAA'),
      admin.call('post', '/courses', { title: 'T', content: { kind: 'link', url: 'x' } }),
    ]);
    for (const res of responses) {
      const text = JSON.stringify(res.body);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(text).not.toMatch(/select|insert|update|constraint|@/i);
    }
  });
});

describe('when a query fails', () => {
  const failed = Object.assign(
    new Error('Failed query: select * from users where email = $1\nparams: owner@example.test'),
    { query: 'select * from users where email = $1', params: ['owner@example.test'] },
  );
  // Whatever is asked of it, awaiting the answer fails the way a Drizzle query does.
  const broken: unknown = new Proxy(() => undefined, {
    get: (_target, key) =>
      key === 'then' ? (_ok: unknown, fail: (err: Error) => void) => fail(failed) : broken,
    apply: () => broken,
  });

  it('answers 500 with no SQL or email in the body or the log', async () => {
    const capture = captureLogs();
    const app = createApp({
      authenticate: signedInAs(PERSON),
      db: broken as Database,
      logger: createLogger({ service: 'api', destination: capture.stream }),
    });

    const responses = await Promise.all([
      request(app).get('/me/courses'),
      request(app).post(`/me/courses/${ID}/launch`),
      request(app).get(`/me/courses/${ID}/outline`),
      request(app).post(`/me/courses/${ID}/items/${ID}/launch`),
      request(app)
        .post(`/me/attempts/${ID}/progress`)
        .send({ launchId: ID, positionSeconds: 1, watchedSeconds: 1 }),
      request(app).post(`/me/attempts/${ID}/complete`),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(500);
      expect(ErrorBody.parse(res.body).error.code).toBe('internal');
      expect(JSON.stringify(res.body)).not.toMatch(/select|users|@/i);
    }
    const logged = JSON.stringify(capture.lines());
    expect(logged).toContain('database query failed');
    expect(logged).not.toMatch(/select \*|owner@example\.test/i);
  });
});
