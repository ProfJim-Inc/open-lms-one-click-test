import type { LearnerProgress } from '@open-lms/contracts';
import { readableTime } from '../_course/facts';
import { readableDate } from '../_course/model';

export type LearnerStatus = 'completed' | 'in_progress' | 'not_started';

/** What the report shows for one enrolment. */
export interface LearnerRow {
  /** The enrolment, which stays the same when a person is removed and enrolled again. */
  key: string;
  userId: string;
  name: string;
  status: LearnerStatus;
  /** 0 to 1, for a bar. */
  share: number;
  /** "Completed 3 Nov 2026", "34% done", "Started" or "Not started". */
  progress: string;
  watched: string;
  lastActive: string;
  enrolled: string;
  removed: boolean;
}

const NO_NAME = 'Name not given';
const NOTHING_YET = 'None';
const HUNDRED = 100;

/** An invited person has no name yet, so their email tells them apart. */
export const shownName = ({
  displayName,
  email,
}: Pick<LearnerProgress, 'displayName' | 'email'>): string => displayName ?? email ?? NO_NAME;

function statusOf({ completedAt, attempt }: LearnerProgress): LearnerStatus {
  if (completedAt !== null) {
    return 'completed';
  }
  return attempt === null ? 'not_started' : 'in_progress';
}

// Rounded down, so nobody reads 100% before the course says it is done.
const percentOf = (share: number): number => Math.floor(share * HUNDRED + Number.EPSILON * HUNDRED);

function progressOf({ completedAt, attempt }: LearnerProgress): string {
  if (completedAt !== null) {
    return `Completed ${readableDate(completedAt)}`;
  }
  if (attempt === null) {
    return 'Not started';
  }
  // A link tells nothing between being opened and being completed.
  const percent = percentOf(attempt.progress);
  return percent === 0 ? 'Started' : `${percent}% done`;
}

// Someone who completed it before attempts were recorded has no attempt to read a date from.
function lastActiveOf({ completedAt, attempt }: LearnerProgress): string {
  const at = attempt?.lastActivityAt ?? completedAt;
  return at === null ? NOTHING_YET : readableDate(at);
}

export function toRow(learner: LearnerProgress): LearnerRow {
  const { attempt } = learner;
  const watched = attempt?.timeSpentSeconds ?? 0;
  return {
    key: learner.enrolmentId,
    userId: learner.userId,
    name: shownName(learner),
    status: statusOf(learner),
    share: learner.completedAt === null ? (attempt?.progress ?? 0) : 1,
    progress: progressOf(learner),
    watched: watched >= 1 ? readableTime(watched) : NOTHING_YET,
    lastActive: lastActiveOf(learner),
    enrolled: readableDate(learner.enrolledAt),
    removed: learner.removedAt !== null,
  };
}
