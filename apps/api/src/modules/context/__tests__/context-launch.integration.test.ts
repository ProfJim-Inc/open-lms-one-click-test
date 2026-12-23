import { type ContextField } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import {
  COACH_CONTENT,
  openTestDb,
  ROLEPLAY_CONTENT,
  seedCourse,
  seedOrganisation,
  stored,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { eq } from 'drizzle-orm';
import { importJWK } from 'jose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { launchClaims } from '../../../__tests__/context-launch-world.js';
import { LAUNCH_ISSUER, testLaunchKey } from '../../../__tests__/launch-key.js';
import { type LogEntry } from '../../../http/request-context.js';
import { seedAccountExecutive, type SeededLearner } from '../../profile/__tests__/seed-learner.js';
import { issueContextLaunch, type ContextLaunchSettings } from '../context-launch.js';
import { type LaunchKey } from '../launch-keys.js';

const NOW = new Date('2026-12-21T10:00:00.000Z');
const COACH_ORIGIN = COACH_CONTENT.contentUrl;

let t: OpenTestDb;
let org: string;
let ae: SeededLearner;
let key: LaunchKey;
let logged: LogEntry[];

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  ae = await seedAccountExecutive(t.db, org);
  ({ key } = await testLaunchKey());
});

beforeEach(() => {
  logged = [];
});

afterAll(async () => {
  await t.close();
});

async function enrol(content: object, userId = ae.userId) {
  const courseId = await seedCourse(t.db, org, content);
  const [{ id }] = await t.db
    .insert(schema.enrolments)
    .values({ organisationId: org, userId, courseId })
    .returning();
  return { courseId, enrolmentId: id };
}

const allow = (itemId: string, allowedFields: ContextField[]) =>
  t.db.insert(schema.contextPolicies).values({ organisationId: org, itemId, allowedFields });

const issue = (courseId: string, settings: Partial<ContextLaunchSettings> = {}) =>
  issueContextLaunch(
    t.db,
    { key, installMode: 'connected', ...settings },
    {
      organisationId: org,
      userId: ae.userId,
      courseId,
      now: NOW,
      log: (entry) => {
        logged.push(entry);
      },
    },
  );

async function issued(courseId: string, settings?: Partial<ContextLaunchSettings>) {
  const result = await issue(courseId, settings);
  if (result.status !== 'issued') {
    throw new Error(`the launch was refused: ${result.reason}`);
  }
  return result;
}

const claimsOf = (signedPacket: string | null, audience: string) =>
  launchClaims(signedPacket, { keys: key.publicKeys, audience, now: NOW });

describe('issuing a context launch', () => {
  it('starts the attempt and signs a packet the published keys verify', async () => {
    const { courseId, enrolmentId } = await enrol(COACH_CONTENT);

    const launch = await issued(courseId);
    const claims = await claimsOf(launch.signedPacket, COACH_ORIGIN);

    const { launchId } = launch;
    expect(await stored.attemptsOf(t.db, enrolmentId)).toHaveLength(1);
    expect(launch.launchUrl).toBe(`${COACH_ORIGIN}/session/coach-profile-7?embed=true`);
    expect(claims).toMatchObject({ tgt: 'coach-profile-7', jti: launchId });
    expect(claims.ctx).toMatchObject({
      item: { id: courseId, kind: 'coach' },
      attemptId: launchId,
      resultUrl: `${LAUNCH_ISSUER}/me/launches/${launchId}/result`,
    });
  });

  it('addresses a roleplay’s packet to the roleplay server and its agent', async () => {
    const { courseId } = await enrol(ROLEPLAY_CONTENT);

    const launch = await issued(courseId);
    const claims = await claimsOf(launch.signedPacket, ROLEPLAY_CONTENT.contentUrl);

    expect(launch.launchUrl).toBe(`${ROLEPLAY_CONTENT.contentUrl}/i/agent-42?embed=true`);
    expect(claims.tgt).toBe('agent-42');
    expect(claims.ctx.item).toEqual({ id: courseId, kind: 'roleplay' });
  });

  it('signs for 15 minutes from the launch, and no longer', async () => {
    const { courseId } = await enrol(COACH_CONTENT);

    const claims = await claimsOf((await issued(courseId)).signedPacket, COACH_ORIGIN);

    expect(claims.iat).toBe(NOW.getTime() / 1000);
    expect(claims.exp - claims.iat).toBe(900);
  });

  it('puts in the packet only what the course’s policy allows', async () => {
    const { courseId } = await enrol(COACH_CONTENT);
    await allow(courseId, ['role', 'skills']);

    const { ctx } = await claimsOf((await issued(courseId)).signedPacket, COACH_ORIGIN);

    expect(ctx.learner).toEqual({ role: 'Account Executive' });
    expect(ctx.weakSkills.map((skill) => skill.name)).toContain('Negotiation');
  });

  it('sends only the envelope for a course with no policy', async () => {
    const { courseId } = await enrol(COACH_CONTENT);

    const { ctx } = await claimsOf((await issued(courseId)).signedPacket, COACH_ORIGIN);

    expect(ctx).toMatchObject({ learner: {}, weakSkills: [] });
    expect(ctx.context).toBeUndefined();
  });

  it('never puts the learner’s id or email in the token', async () => {
    const { courseId } = await enrol(COACH_CONTENT);
    await allow(courseId, ['role', 'team', 'skills']);
    const [{ email }] = await t.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, ae.userId));

    const claims = JSON.stringify(
      await claimsOf((await issued(courseId)).signedPacket, COACH_ORIGIN),
    );

    expect(claims).not.toContain(ae.userId);
    expect(claims).not.toContain(email);
  });

  // A verifier takes each `jti` once, so a reload must not repeat the id of the launch before.
  it('gives two launches of the same course different packet ids, each its own', async () => {
    const { courseId } = await enrol(COACH_CONTENT);

    const first = await issued(courseId);
    const second = await issued(courseId);
    const one = await claimsOf(first.signedPacket, COACH_ORIGIN);
    const two = await claimsOf(second.signedPacket, COACH_ORIGIN);

    expect(second.launchId).not.toBe(first.launchId);
    expect([one.jti, one.ctx.attemptId]).toEqual([first.launchId, first.launchId]);
    expect([two.jti, two.ctx.attemptId]).toEqual([second.launchId, second.launchId]);
  });

  it('keeps one attempt, which carries the latest launch’s id for its result to find', async () => {
    const { courseId, enrolmentId } = await enrol(COACH_CONTENT);

    await issued(courseId);
    const latest = await issued(courseId);

    const attempts = await stored.attemptsOf(t.db, enrolmentId);
    expect(attempts).toHaveLength(1);
    expect(attempts[0].state.launchId).toBe(latest.launchId);
    expect(latest.launchId).not.toBe(attempts[0].id);
  });
});

describe('a context launch that cannot carry context', () => {
  const brokenKey = async (): Promise<LaunchKey> => ({
    ...key,
    privateKey: (await importJWK(key.publicKeys.keys[0], 'ES256')) as CryptoKey,
  });

  it('still opens the item, with no packet, when signing fails', async () => {
    const { courseId, enrolmentId } = await enrol(COACH_CONTENT);

    const launch = await issued(courseId, { key: await brokenKey() });

    expect(launch.signedPacket).toBeNull();
    expect(launch.launchUrl).toBe(`${COACH_ORIGIN}/session/coach-profile-7?embed=true`);
    expect(await stored.attemptsOf(t.db, enrolmentId)).toHaveLength(1);
  });

  it('says in one error line which step failed, with ids only', async () => {
    const { courseId, enrolmentId } = await enrol(COACH_CONTENT);

    const launch = await issued(courseId, { key: await brokenKey() });

    const [attempt] = await stored.attemptsOf(t.db, enrolmentId);
    expect(logged.filter((line) => line.level === 'error')).toEqual([
      {
        level: 'error',
        msg: 'launch context failed',
        launchId: launch.launchId,
        attemptId: attempt.id,
        itemId: courseId,
        organisationId: org,
        step: 'sign',
        error: expect.any(String),
      },
    ]);
  });
});

describe('a context launch that is refused', () => {
  it.each([
    ['set to internal-only', 'internal-only'],
    ['with no install mode set', undefined],
    ['with an install mode nobody knows', 'everywhere'],
  ])('opens nothing on an install %s, and reads and writes nothing', async (_, installMode) => {
    const { courseId } = await enrol(COACH_CONTENT);
    const before = await stored.everything(t.db);

    const result = await issue(courseId, { installMode });

    expect(result).toEqual({ status: 'refused', reason: 'internal-only' });
    expect(await stored.everything(t.db)).toEqual(before);
  });

  it.each([
    ['a link', {}],
    ['a link that completes when opened', { completionRule: 'on_open' }],
  ])('refuses %s as the wrong kind, and starts no attempt', async (_, content) => {
    const { courseId, enrolmentId } = await enrol(content);

    const result = await issue(courseId);

    expect(result).toEqual({ status: 'refused', reason: 'wrong_kind' });
    expect(await stored.attemptsOf(t.db, enrolmentId)).toEqual([]);
    expect((await stored.enrolment(t.db, enrolmentId)).completedAt).toBeNull();
  });

  it('refuses a learner who is not enrolled', async () => {
    const courseId = await seedCourse(t.db, org, COACH_CONTENT);

    expect(await issue(courseId)).toEqual({ status: 'refused', reason: 'not_enrolled' });
  });
});

describe('what a context launch logs', () => {
  it('writes one line for a launch it issued, with ids and block names only', async () => {
    const { courseId, enrolmentId } = await enrol(COACH_CONTENT);

    const launch = await issued(courseId);

    const [attempt] = await stored.attemptsOf(t.db, enrolmentId);
    expect(logged.filter((line) => line.msg.startsWith('launch'))).toEqual([
      {
        level: 'info',
        msg: 'launch issued',
        launchId: launch.launchId,
        attemptId: attempt.id,
        itemId: courseId,
        itemKind: 'coach',
        organisationId: org,
        signed: true,
        blocks: [],
      },
    ]);
  });

  it('hands its log to the packet builder, so that line carries the same request', async () => {
    const { courseId } = await enrol(COACH_CONTENT);

    await issued(courseId);

    expect(logged.map((line) => line.msg)).toEqual(['context packet built', 'launch issued']);
  });

  it('writes one line for a launch it refused, with the reason', async () => {
    const { courseId } = await enrol({});

    await issue(courseId);

    expect(logged).toEqual([
      {
        level: 'info',
        msg: 'launch refused',
        itemId: courseId,
        organisationId: org,
        reason: 'wrong_kind',
      },
    ]);
  });
});
