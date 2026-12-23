// What the caller's own courses add up to, from the same courses the mock lists for them.
import type { MyLearningSummary } from '@open-lms/contracts';
import type { MockEnrolment } from './courses.ts';
import { attemptOf, ok, seenBy, stateOf, type Answer } from './learning.ts';
import type { Session } from './sessions.ts';

const MONTHS = 6;
const RECENT = 4;
const MONTH_LENGTH = 7;

function monthsOf(mine: readonly MockEnrolment[], now: Date): MyLearningSummary['months'] {
  return Array.from({ length: MONTHS }, (_unused, index) => {
    const back = MONTHS - 1 - index;
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back));
    const month = start.toISOString().slice(0, MONTH_LENGTH);
    return { month, completed: mine.filter((one) => one.completedAt?.startsWith(month)).length };
  });
}

function recentlyIn(enrolment: MockEnrolment): MyLearningSummary['recent'] {
  const state = stateOf(enrolment);
  const attempt = attemptOf(enrolment);
  const lastActivityAt = attempt?.lastActivityAt ?? enrolment.completedAt;
  if (state === 'not_started' || lastActivityAt === null) {
    return [];
  }
  const { id: courseId, title } = enrolment.course;
  const progress = state === 'completed' ? 1 : (attempt?.progress ?? 0);
  return [{ courseId, title, state, progress, lastActivityAt }];
}

export function readSummary(session: Session): Answer {
  const now = new Date();
  const mine = seenBy(session);
  const countOf = (state: string): number => mine.filter((one) => stateOf(one) === state).length;
  const summary: MyLearningSummary = {
    asOf: now.toISOString(),
    courses: {
      total: mine.length,
      notStarted: countOf('not_started'),
      inProgress: countOf('in_progress'),
      completed: countOf('completed'),
    },
    timeSpentSeconds: mine.reduce((sum, one) => sum + (attemptOf(one)?.timeSpentSeconds ?? 0), 0),
    months: monthsOf(mine, now),
    recent: mine
      .flatMap(recentlyIn)
      .sort((a, b) => Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt))
      .slice(0, RECENT),
  };
  return ok(summary);
}
