import { schema } from '@open-lms/db';
import { openTestDb, seedCourse, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { ContextPacket } from '@open-lms/contracts';
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from 'jose';
import request, { type Response } from 'supertest';
import { type AppOptions } from '../app.js';
import { type LaunchKey } from '../modules/context/launch-keys.js';
import {
  seedAccountExecutive,
  type SeededLearner,
} from '../modules/profile/__tests__/seed-learner.js';
import { LAUNCH_ISSUER, testLaunchKey } from './launch-key.js';
import { loggedApp, type Line } from './logged-app.js';
import { startSignIn, type Caller, type SignIn } from './sign-in.js';

export const launchPath = (courseId: string): string => `/me/courses/${courseId}/context-launch`;

/** One organisation with an Account Executive who can sign in, and a launch key. */
export interface LaunchWorld {
  t: OpenTestDb;
  signIn: SignIn;
  org: string;
  otherOrg: string;
  key: LaunchKey;
  ae: SeededLearner;
  learner: Caller;
  close: () => Promise<void>;
}

export async function openLaunchWorld(): Promise<LaunchWorld> {
  const t = await openTestDb();
  const signIn = await startSignIn(t.db);
  const org = await seedOrganisation(t.db);
  const otherOrg = await seedOrganisation(t.db);
  const ae = await seedAccountExecutive(t.db, org);
  const learner = { userId: ae.userId, token: await signIn.tokenFor(ae.userId) };
  const { key } = await testLaunchKey();
  const close = async (): Promise<void> => {
    await signIn.idp.close();
    await t.close();
  };
  return { t, signIn, org, otherOrg, key, ae, learner, close };
}

export interface Enrolled {
  courseId: string;
  enrolmentId: string;
}

/** A new course of the world's organisation, with the person enrolled in it. */
export async function enrol(w: LaunchWorld, content: object, userId: string): Promise<Enrolled> {
  const courseId = await seedCourse(w.t.db, w.org, content);
  const [{ id }] = await w.t.db
    .insert(schema.enrolments)
    .values({ organisationId: w.org, userId, courseId })
    .returning();
  return { courseId, enrolmentId: id };
}

/** The real app as an install with a launch key and learner context switched on. */
export const contextLaunchApp = (w: LaunchWorld, options: AppOptions = {}) =>
  loggedApp({
    db: w.t.db,
    authenticate: w.signIn.authenticate,
    launchKey: w.key,
    contextInstallMode: 'connected',
    ...options,
  });

export interface Verifier {
  keys: JSONWebKeySet;
  /** The verifier's own origin, which the packet must be addressed to. */
  audience: string;
  /** Left out, the packet is checked against the time now. */
  now?: Date;
}

/** Checks a signed packet the way a coach or roleplay server does, and returns its claims. */
export async function launchClaims(signedPacket: string | null, verifier: Verifier) {
  const { payload } = await jwtVerify(signedPacket ?? '', createLocalJWKSet(verifier.keys), {
    issuer: LAUNCH_ISSUER,
    audience: verifier.audience,
    typ: 'lms-context+jwt',
    algorithms: ['ES256'],
    currentDate: verifier.now,
  });
  const { jti, iat, exp, tgt } = payload;
  return { jti, iat: iat ?? 0, exp: exp ?? 0, tgt, ctx: ContextPacket.parse(payload.ctx) };
}

export interface Sent {
  res: Response;
  lines: Line[];
  reqId: string;
}

/** Asks for one launch through the real app, and returns the answer and every line it wrote. */
export async function askToLaunch(
  w: LaunchWorld,
  caller: Pick<Caller, 'token'> | undefined,
  courseId: string,
  options: AppOptions = {},
): Promise<Sent> {
  const { app, lines } = contextLaunchApp(w, options);
  const asked = request(app).post(launchPath(courseId));
  const res = await (caller ? asked.set('authorization', `Bearer ${caller.token}`) : asked);
  return { res, lines: lines(), reqId: res.headers['x-request-id'] as string };
}
