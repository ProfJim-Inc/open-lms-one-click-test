import { ContextLaunchResponse, type ContextField } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { COACH_CONTENT, stored } from '@open-lms/db/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  askToLaunch,
  enrol,
  openLaunchWorld,
  type LaunchWorld,
} from '../../__tests__/context-launch-world.js';
import { domainLine, domainLines } from '../../__tests__/logged-app.js';
import { AE_SKILLS } from '../../modules/profile/__tests__/seed-learner.js';

const LEARNER = { email: 'riya.launch@example.test', displayName: 'Riya Launch' };

let w: LaunchWorld;

beforeAll(async () => {
  w = await openLaunchWorld();
  await w.t.db.update(schema.users).set(LEARNER).where(eq(schema.users.id, w.learner.userId));
});

afterAll(async () => {
  await w.close();
});

const mine = (content: object) => enrol(w, content, w.learner.userId);

async function allowEverything(itemId: string) {
  const allowedFields: ContextField[] = ['role', 'team', 'skills'];
  await w.t.db
    .insert(schema.contextPolicies)
    .values({ organisationId: w.org, itemId, allowedFields });
}

describe('what a context launch logs through the real app', () => {
  it('writes the packet line and the launch line, each with the request and the caller', async () => {
    const { courseId, enrolmentId } = await mine(COACH_CONTENT);
    await allowEverything(courseId);

    const { res, lines, reqId } = await askToLaunch(w, w.learner, courseId);

    const { launchId } = ContextLaunchResponse.parse(res.body);
    const [attempt] = await stored.attemptsOf(w.t.db, enrolmentId);
    const item = { itemId: courseId, itemKind: 'coach' };
    expect(domainLines(lines)).toEqual([
      domainLine(reqId, w.learner.userId, 'context packet built', {
        ...item,
        weakSkillCount: expect.any(Number),
        blocks: [],
      }),
      domainLine(reqId, w.learner.userId, 'launch issued', {
        ...item,
        launchId,
        attemptId: attempt.id,
        organisationId: w.org,
        signed: true,
        blocks: [],
      }),
    ]);
  });

  it.each([
    ['a link', {}, {}, 'wrong_kind'],
    ['a course that is not published', { ...COACH_CONTENT, published: false }, {}, 'not_published'],
    [
      'an install that keeps data inside',
      COACH_CONTENT,
      { contextInstallMode: 'internal-only' },
      'internal-only',
    ],
  ])('writes one line with the reason when it refuses %s', async (_, content, options, reason) => {
    const { courseId } = await mine(content);

    const { lines, reqId } = await askToLaunch(w, w.learner, courseId, options);

    expect(domainLines(lines)).toEqual([
      domainLine(reqId, w.learner.userId, 'launch refused', {
        itemId: courseId,
        organisationId: w.org,
        reason,
      }),
    ]);
  });

  it('writes no launch line for a request with no sign-in', async () => {
    const { courseId } = await mine(COACH_CONTENT);

    const { lines } = await askToLaunch(w, undefined, courseId);

    expect(domainLines(lines)).toEqual([]);
  });
});

describe('what a context launch never logs', () => {
  it('keeps names, the token, the packet, what it holds and the addresses out of every line', async () => {
    const { courseId } = await mine(COACH_CONTENT);
    await allowEverything(courseId);

    const issued = await askToLaunch(w, w.learner, courseId);
    const refused = await askToLaunch(w, w.learner, (await mine({})).courseId);

    const { signedPacket, launchUrl } = ContextLaunchResponse.parse(issued.res.body);
    const written = JSON.stringify([...issued.lines, ...refused.lines]);
    const secrets = [
      LEARNER.email,
      LEARNER.displayName,
      w.learner.token,
      signedPacket ?? 'no packet was signed',
      launchUrl,
      new URL(launchUrl).host,
      COACH_CONTENT.launchTargetId,
      w.ae.jobRole.name,
      ...w.ae.teams.map((team) => team.name),
      ...AE_SKILLS.map((skill) => skill.name),
    ];
    expect(signedPacket).not.toBeNull();
    for (const secret of secrets) {
      expect(written).not.toContain(secret);
    }
  });
});
