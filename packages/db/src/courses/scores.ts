import { and, asc, eq, inArray, isNotNull, or, type SQL } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { currentAttempt } from './my-course.js';
import { itemOfAttempt, playedKind } from './played.js';

const {
  attempts,
  cmi5Registrations,
  courseItems,
  courseModules,
  courses,
  enrolments,
  ltiLineItems,
  ltiResults,
  scormAttempts,
} = schema;

/** What content reported about how well someone did, as it is kept. Only one kind is filled. */
export interface KeptResult {
  enrolmentId: string;
  /** Null for a course that is not made of modules. */
  item: { id: string; title: string } | null;
  completedAt: Date | null;
  scorm: Pick<typeof scormAttempts.$inferSelect, 'success' | 'scoreRaw' | 'scoreScaled'> | null;
  /** The registration, for the standards library to read. */
  cmi5: { record: unknown } | null;
  lti: Pick<
    typeof ltiResults.$inferSelect,
    'scoreGiven' | 'scoreMaximum' | 'activityProgress' | 'gradingProgress'
  > | null;
}

const plays = (kind: 'scorm' | 'cmi5' | 'lti'): SQL => eq(playedKind, kind);

const RESULT = {
  enrolmentId: enrolments.id,
  item: { id: courseItems.id, title: courseItems.title },
  completedAt: attempts.completedAt,
  scorm: {
    success: scormAttempts.success,
    scoreRaw: scormAttempts.scoreRaw,
    scoreScaled: scormAttempts.scoreScaled,
  },
  cmi5: { record: cmi5Registrations.record },
  lti: {
    scoreGiven: ltiResults.scoreGiven,
    scoreMaximum: ltiResults.scoreMaximum,
    activityProgress: ltiResults.activityProgress,
    gradingProgress: ltiResults.gradingProgress,
  },
};

const reported = or(
  isNotNull(scormAttempts.attemptId),
  isNotNull(cmi5Registrations.id),
  isNotNull(ltiResults.lineItemId),
);

/** The course's own attempt, and one for each of its items that was started. */
const playedAttempt = and(
  eq(attempts.enrolmentId, enrolments.id),
  or(isNotNull(attempts.itemId), currentAttempt),
);

const currentLineItem = and(
  eq(ltiLineItems.courseId, courses.id),
  eq(ltiLineItems.toolId, courses.ltiToolId),
  plays('lti'),
);

/**
 * What the content of these enrolments reported, items in the order of their course. Whoever asks
 * has already checked that the enrolments may be read. Nothing of an item that was taken out, of
 * an earlier attempt, or of a tool the course no longer opens.
 */
export async function listKeptResults(
  db: Database,
  organisationId: string,
  enrolmentIds: readonly string[],
): Promise<KeptResult[]> {
  if (enrolmentIds.length === 0) {
    return [];
  }
  return db
    .select(RESULT)
    .from(enrolments)
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .innerJoin(attempts, playedAttempt)
    .leftJoin(courseItems, itemOfAttempt)
    .leftJoin(courseModules, eq(courseModules.id, courseItems.moduleId))
    .leftJoin(scormAttempts, and(eq(scormAttempts.attemptId, attempts.id), plays('scorm')))
    .leftJoin(cmi5Registrations, and(eq(cmi5Registrations.attemptId, attempts.id), plays('cmi5')))
    .leftJoin(ltiLineItems, currentLineItem)
    .leftJoin(
      ltiResults,
      and(eq(ltiResults.attemptId, attempts.id), eq(ltiResults.lineItemId, ltiLineItems.id)),
    )
    .where(
      and(
        eq(enrolments.organisationId, organisationId),
        inArray(enrolments.id, [...enrolmentIds]),
        reported,
      ),
    )
    .orderBy(asc(courseModules.position), asc(courseItems.position));
}
