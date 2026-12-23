import { eq, sql } from 'drizzle-orm';
import { type AuditActor } from '../audit.js';
import * as schema from '../schema.js';
import { seedPerson, type TestDb } from './test-db.js';

const { attempts, courses, enrolments } = schema;

type NewCourse = typeof courses.$inferInsert;

export const LINK_CONTENT = {
  kind: 'link',
  contentUrl: 'https://example.test/page',
  completionRule: 'on_confirm',
} satisfies Partial<NewCourse>;

export const VIDEO_CONTENT = {
  kind: 'video',
  contentUrl: 'https://example.test/video.mp4',
  completionRule: 'watched_share',
  completionPercent: 90,
  durationSeconds: 600,
} satisfies Partial<NewCourse>;

export const COACH_CONTENT = {
  kind: 'coach',
  contentUrl: 'https://coach.example.test',
  completionRule: 'on_result',
  launchTargetId: 'coach-profile-7',
} satisfies Partial<NewCourse>;

export const ROLEPLAY_CONTENT = {
  kind: 'roleplay',
  contentUrl: 'https://roleplay.example.test',
  completionRule: 'on_result',
  launchTargetId: 'agent-42',
} satisfies Partial<NewCourse>;

/** Makes a change nobody is recorded for, for tests about something else. */
export const unnamed = (organisationId: string): AuditActor => ({
  organisationId,
  id: null,
  requestId: null,
});

let counter = 0;

/** A published link course, unless the overrides say otherwise. */
export async function seedCourse(
  db: TestDb,
  organisationId: string,
  overrides: Partial<NewCourse> = {},
): Promise<string> {
  counter += 1;
  const [course] = await db
    .insert(courses)
    .values({
      organisationId,
      title: `Course ${counter}`,
      published: true,
      ...LINK_CONTENT,
      ...overrides,
    })
    .returning();
  return course.id;
}

export interface SeededEnrolment {
  id: string;
  organisationId: string;
  userId: string;
  courseId: string;
}

/** An active person enrolled in a new course. */
export async function seedEnrolment(
  db: TestDb,
  organisationId: string,
  course: Partial<NewCourse> = {},
): Promise<SeededEnrolment> {
  const courseId = await seedCourse(db, organisationId, course);
  const userId = await seedPerson(db, organisationId, { status: 'active' });
  const [{ id }] = await db
    .insert(enrolments)
    .values({ organisationId, userId, courseId })
    .returning();
  return { id, organisationId, userId, courseId };
}

/** Moves an attempt's last activity into the past, as if that long had gone by. */
export async function ageAttempt(db: TestDb, attemptId: string, seconds: number): Promise<void> {
  await db
    .update(attempts)
    .set({ lastActivityAt: sql`now() - make_interval(secs => ${seconds})` })
    .where(eq(attempts.id, attemptId));
}

/** What the tables hold, for tests in packages that do not write queries themselves. */
export const stored = {
  course: async (db: TestDb, id: string) =>
    (await db.select().from(courses).where(eq(courses.id, id)))[0],
  coursesTitled: (db: TestDb, title: string) =>
    db.select().from(courses).where(eq(courses.title, title)),
  enrolment: async (db: TestDb, id: string) =>
    (await db.select().from(enrolments).where(eq(enrolments.id, id)))[0],
  enrolmentsOf: (db: TestDb, userId: string) =>
    db.select().from(enrolments).where(eq(enrolments.userId, userId)),
  attempt: async (db: TestDb, id: string) =>
    (await db.select().from(attempts).where(eq(attempts.id, id)))[0],
  attemptsOf: (db: TestDb, enrolmentId: string) =>
    db.select().from(attempts).where(eq(attempts.enrolmentId, enrolmentId)),
  /** Every course, enrolment and attempt, to compare around something that must not write. */
  everything: async (db: TestDb) => ({
    courses: await db.select().from(courses).orderBy(courses.id),
    enrolments: await db.select().from(enrolments).orderBy(enrolments.id),
    attempts: await db.select().from(attempts).orderBy(attempts.id),
  }),
};

export async function deactivate(db: TestDb, userId: string): Promise<void> {
  await db
    .update(schema.users)
    .set({ status: 'deactivated', deactivatedAt: new Date() })
    .where(eq(schema.users.id, userId));
}
