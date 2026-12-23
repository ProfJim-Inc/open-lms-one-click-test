import { ContextLaunchResponse, ErrorBody } from '@open-lms/contracts';
import { removeEnrolment } from '@open-lms/db';
import {
  COACH_CONTENT,
  deactivate,
  ROLEPLAY_CONTENT,
  seedCourse,
  stored,
  VIDEO_CONTENT,
} from '@open-lms/db/testing';
import { importJWK } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  askToLaunch,
  contextLaunchApp,
  enrol,
  launchClaims,
  launchPath,
  openLaunchWorld,
  type LaunchWorld,
} from '../../__tests__/context-launch-world.js';
import { type AppOptions } from '../../app.js';
import { type RouteInfo } from '../../http/route.js';
import { type LaunchKey } from '../../modules/context/launch-keys.js';

const ROUTE = '/me/courses/:courseId/context-launch';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const NO_KEY: AppOptions = { launchKey: undefined };

let w: LaunchWorld;

beforeAll(async () => {
  w = await openLaunchWorld();
});

afterAll(async () => {
  await w.close();
});

const codeOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error.code;
const mine = (content: object) => enrol(w, content, w.learner.userId);
const launch = (courseId: string, options?: AppOptions) =>
  askToLaunch(w, w.learner, courseId, options);

/** Checks the packet the way a coach server does: against the keys this API serves. */
async function verified(signedPacket: string | null, audience: string) {
  const served = await request(contextLaunchApp(w).app).get('/.well-known/jwks.json');
  return launchClaims(signedPacket, { keys: served.body, audience });
}

describe('POST /me/courses/:courseId/context-launch', () => {
  it('starts my attempt at a coach and answers its address and my signed packet', async () => {
    const { courseId, enrolmentId } = await mine(COACH_CONTENT);

    const { res } = await launch(courseId);

    expect(res.status).toBe(200);
    const answer = ContextLaunchResponse.parse(res.body);
    const [attempt] = await stored.attemptsOf(w.t.db, enrolmentId);
    expect(attempt.state.launchId).toBe(answer.launchId);
    expect(answer.launchUrl).toBe('https://coach.example.test/session/coach-profile-7?embed=true');
    const claims = await verified(answer.signedPacket, 'https://coach.example.test');
    expect(claims).toMatchObject({ tgt: 'coach-profile-7', jti: answer.launchId });
    expect(claims.ctx.attemptId).toBe(answer.launchId);
    expect(claims.ctx.item).toEqual({ id: courseId, kind: 'coach' });
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(900);
  });

  it('answers a roleplay at its agent page, with a packet for that agent', async () => {
    const { courseId } = await mine(ROLEPLAY_CONTENT);

    const answer = ContextLaunchResponse.parse((await launch(courseId)).res.body);

    expect(answer.launchUrl).toBe('https://roleplay.example.test/i/agent-42?embed=true');
    const claims = await verified(answer.signedPacket, 'https://roleplay.example.test');
    expect(claims.tgt).toBe('agent-42');
  });

  it('answers nothing but the launch’s id, the address and the packet, and is never cached', async () => {
    const { courseId } = await mine(COACH_CONTENT);

    const { res } = await launch(courseId);

    expect(Object.keys(res.body).sort()).toEqual(['launchId', 'launchUrl', 'signedPacket']);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  // The page asks again on every load, and a verifier takes each packet id once.
  it('answers a new launch id, and a packet under it, each time I open the course', async () => {
    const { courseId, enrolmentId } = await mine(COACH_CONTENT);

    const first = ContextLaunchResponse.parse((await launch(courseId)).res.body);
    const second = ContextLaunchResponse.parse((await launch(courseId)).res.body);

    const claims = await verified(second.signedPacket, 'https://coach.example.test');
    const attempts = await stored.attemptsOf(w.t.db, enrolmentId);
    expect(second.launchId).not.toBe(first.launchId);
    expect(claims.jti).toBe(second.launchId);
    expect(attempts.map((attempt) => attempt.state.launchId)).toEqual([second.launchId]);
  });

  it('is declared through the route helper, for the signed-in person only', () => {
    const routes = contextLaunchApp(w).app.locals.routes as RouteInfo[];
    expect(routes.filter((route) => route.path === ROUTE)).toEqual([
      { method: 'post', path: ROUTE, access: 'signed-in' },
    ]);
  });

  it('still opens the item, with no packet, when the packet cannot be signed', async () => {
    const { courseId } = await mine(COACH_CONTENT);
    const publicOnly = (await importJWK(w.key.publicKeys.keys[0], 'ES256')) as CryptoKey;
    const launchKey: LaunchKey = { ...w.key, privateKey: publicOnly };

    const { res } = await launch(courseId, { launchKey });

    expect(res.status).toBe(200);
    expect(ContextLaunchResponse.parse(res.body)).toMatchObject({
      launchUrl: 'https://coach.example.test/session/coach-profile-7?embed=true',
      signedPacket: null,
    });
  });
});

describe('a context launch that is refused', () => {
  const noAttempts = async (enrolmentId: string) =>
    expect(await stored.attemptsOf(w.t.db, enrolmentId)).toEqual([]);

  it('answers 401 to a request with no sign-in', async () => {
    const { courseId, enrolmentId } = await mine(COACH_CONTENT);

    const { res } = await askToLaunch(w, undefined, courseId);

    expect([res.status, codeOf(res)]).toEqual([401, 'unauthenticated']);
    await noAttempts(enrolmentId);
  });

  it('answers 403 to a person who is not enrolled', async () => {
    const courseId = await seedCourse(w.t.db, w.org, COACH_CONTENT);

    const { res } = await launch(courseId);

    expect([res.status, codeOf(res)]).toEqual([403, 'not_enrolled']);
  });

  it('answers 403 once the enrolment is taken away', async () => {
    const { courseId } = await mine(COACH_CONTENT);
    const target = { organisationId: w.org, courseId, userId: w.learner.userId };
    await removeEnrolment(w.t.db, target);

    const { res } = await launch(courseId);

    expect([res.status, codeOf(res)]).toEqual([403, 'not_enrolled']);
  });

  it('answers 409 for a course that is not published, and starts no attempt', async () => {
    const { courseId, enrolmentId } = await mine({ ...COACH_CONTENT, published: false });

    const { res } = await launch(courseId);

    expect([res.status, codeOf(res)]).toEqual([409, 'course_not_published']);
    await noAttempts(enrolmentId);
  });

  it.each([
    ['a link', {}],
    ['a link that completes when opened', { completionRule: 'on_open' }],
    ['a video', VIDEO_CONTENT],
  ])('answers 409 for %s, which is the wrong kind, and starts no attempt', async (_, content) => {
    const { courseId, enrolmentId } = await mine(content);

    const { res } = await launch(courseId);

    expect([res.status, codeOf(res)]).toEqual([409, 'conflict']);
    await noAttempts(enrolmentId);
    expect((await stored.enrolment(w.t.db, enrolmentId)).completedAt).toBeNull();
  });

  it.each([
    ['a course that does not exist', () => Promise.resolve(UNKNOWN_ID)],
    ['a course of another organisation', () => seedCourse(w.t.db, w.otherOrg, COACH_CONTENT)],
  ])('answers 404 for %s', async (_, course) => {
    const { res } = await launch(await course());

    expect([res.status, codeOf(res)]).toEqual([404, 'not_found']);
  });

  it('answers 400 for a course id that is not one', async () => {
    const { res } = await launch('not-an-id');

    expect([res.status, codeOf(res)]).toEqual([400, 'validation_failed']);
  });

  it('answers 403 to a deactivated person, and starts no attempt', async () => {
    const person = await w.signIn.caller(w.org);
    const { courseId, enrolmentId } = await enrol(w, COACH_CONTENT, person.userId);
    await deactivate(w.t.db, person.userId);

    const { res } = await askToLaunch(w, person, courseId);

    expect([res.status, codeOf(res)]).toEqual([403, 'deactivated']);
    await noAttempts(enrolmentId);
  });
});

describe('a context launch on an install that keeps learner data inside', () => {
  it.each([
    ['set to internal-only', 'internal-only'],
    ['with no install mode set', undefined],
  ])('answers 409 on an install %s, and starts no attempt', async (_, contextInstallMode) => {
    const { courseId, enrolmentId } = await mine(COACH_CONTENT);

    const { res } = await launch(courseId, { contextInstallMode });

    expect([res.status, codeOf(res)]).toEqual([409, 'launch_unavailable']);
    expect(await stored.attemptsOf(w.t.db, enrolmentId)).toEqual([]);
  });
});

describe('with no launch key, which leaves the feature off', () => {
  it.each([
    ['no key is set', NO_KEY],
    ['the key that is set cannot be used', { ...NO_KEY, launchSigningBroken: true }],
  ])('is not served when %s, and starts no attempt', async (_, options) => {
    const { courseId, enrolmentId } = await mine(COACH_CONTENT);

    const { res } = await launch(courseId, options);

    expect([res.status, codeOf(res)]).toEqual([404, 'not_found']);
    expect(await stored.attemptsOf(w.t.db, enrolmentId)).toEqual([]);
  });

  it('is not declared', () => {
    const routes = contextLaunchApp(w, NO_KEY).app.locals.routes as RouteInfo[];
    expect(routes.map((route) => route.path)).not.toContain(ROUTE);
  });

  it('leaves the launch of a link as it was', async () => {
    const { courseId } = await mine({});
    const { app } = contextLaunchApp(w, NO_KEY);

    const res = await request(app)
      .post(`/me/courses/${courseId}/launch`)
      .set('authorization', `Bearer ${w.learner.token}`);

    expect(res.status).toBe(200);
    expect(res.body.content).toMatchObject({ kind: 'link' });
    expect(launchPath(courseId)).not.toBe(`/me/courses/${courseId}/launch`);
  });
});
