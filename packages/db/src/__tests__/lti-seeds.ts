import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { launchCourse } from '../courses/launch.js';
import { openLtiLaunch, spendLtiStart } from '../lti/launches.js';
import { type LtiToolValues } from '../lti/tools.js';
import { type PeoplePolicy } from '../people/types.js';
import * as schema from '../schema.js';
import { seedCourse } from './course-seeds.js';
import { seedPerson, type TestDb } from './test-db.js';

const { enrolments, ltiTools } = schema;

/** Only an IT admin may manage LTI, as `platform.manage` gives. */
export const ltiPolicy: PeoplePolicy = {
  mayAct: (roles) => roles.includes('it_admin'),
  mayManage: () => true,
  mayAssign: () => true,
  canManageRoles: () => false,
  protectedRole: 'it_admin',
};

export const TOOL_VALUES: LtiToolValues = {
  name: 'Practice coach',
  loginUrl: 'https://tool.example.test/login',
  redirectUris: ['https://tool.example.test/launch'],
  jwksUrl: 'https://tool.example.test/jwks',
  publicJwk: null,
  targetLinkUri: 'https://tool.example.test/launch',
  custom: {},
  allowedFields: [],
};

export const digest = (secret: string): string => createHash('sha256').update(secret).digest('hex');
export const secret = (): string => randomBytes(32).toString('base64url');

export async function seedLtiTool(
  db: TestDb,
  organisationId: string,
  values: Partial<LtiToolValues> = {},
): Promise<typeof ltiTools.$inferSelect> {
  const [tool] = await db
    .insert(ltiTools)
    .values({ ...TOOL_VALUES, ...values, organisationId })
    .returning();
  return tool;
}

export interface LtiLearner {
  organisationId: string;
  userId: string;
  courseId: string;
  toolId: string;
  enrolmentId: string;
}

/** An active person enrolled in a published course that launches a new tool. */
export async function seedLtiLearner(
  db: TestDb,
  organisationId: string,
  tool: Partial<LtiToolValues> = {},
): Promise<LtiLearner> {
  const { id: toolId } = await seedLtiTool(db, organisationId, tool);
  const courseId = await seedCourse(db, organisationId, {
    kind: 'lti',
    ltiToolId: toolId,
    contentUrl: 'https://tool.example.test/launch?activity=1',
    completionRule: 'tool_reports',
  });
  const userId = await seedPerson(db, organisationId, {
    status: 'active',
    displayName: 'Ada Lane',
    email: `ada-${crypto.randomUUID()}@example.test`,
  });
  const [enrolment] = await db
    .insert(enrolments)
    .values({ organisationId, userId, courseId })
    .returning();
  return { organisationId, userId, courseId, toolId, enrolmentId: enrolment.id };
}

/** Launches the course and opens and starts an LTI launch, as the browser would. */
export async function startedLaunch(db: TestDb, learner: LtiLearner) {
  const launched = await launchCourse(db, learner);
  if (launched.status !== 'launched') {
    throw new Error(`the course did not launch: ${launched.status}`);
  }
  const start = secret();
  const bind = secret();
  const opened = await openLtiLaunch(db, {
    ...learner,
    attemptId: launched.attempt.id,
    startHash: digest(start),
  });
  await spendLtiStart(db, opened.launchId, digest(start), digest(bind));
  return { ...opened, attemptId: launched.attempt.id, bind };
}

export const toolRow = async (db: TestDb, id: string) =>
  (await db.select().from(ltiTools).where(eq(ltiTools.id, id)))[0];

/** One row in every LTI table of an organisation: a launch, a score, a token and a subject. */
export async function seedEveryLtiTable(db: TestDb, organisationId: string): Promise<void> {
  const { toolId, userId, courseId, enrolmentId } = await seedLtiLearner(db, organisationId);
  const soon = new Date(Date.now() + 60_000);
  const ids = { organisationId, toolId };
  const [attempt] = await db
    .insert(schema.attempts)
    .values({ organisationId, enrolmentId })
    .returning();
  await db.insert(schema.ltiLaunches).values({
    ...ids,
    userId,
    courseId,
    attemptId: attempt.id,
    startHash: digest(secret()),
    expiresAt: soon,
  });
  await db.insert(schema.ltiSubjects).values({ ...ids, userId });
  await db
    .insert(schema.ltiAccessTokens)
    .values({ ...ids, tokenHash: digest(secret()), scopes: [], expiresAt: soon });
  const [lineItem] = await db
    .insert(schema.ltiLineItems)
    .values({ ...ids, courseId })
    .returning();
  await db.insert(schema.ltiResults).values({
    organisationId,
    lineItemId: lineItem.id,
    userId,
    attemptId: attempt.id,
    activityProgress: 'Started',
    gradingProgress: 'NotReady',
    scoredAt: new Date(),
  });
}
