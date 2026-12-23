import type { PathLearner } from '@open-lms/contracts';
import { readableDate } from '../../_course/model';
import { shownName } from '../../_learners/model';
import { coursesText } from '../_copy/paths';

export interface PathLearnerRow {
  key: string;
  name: string;
  /** "2 of 5 courses" or "Completed". */
  progress: string;
  /** The day it was completed; null before that. */
  doneOn: string | null;
  /** 0 to 1, for a bar. */
  share: number;
  /** The date alone, for a column that says what it is. Null without one. */
  due: string | null;
  overdue: boolean;
  given: string;
}

function progressOf({ completedAt, completedCourses, totalCourses }: PathLearner): string {
  if (completedAt !== null) {
    return 'Completed';
  }
  return totalCourses === 0
    ? 'No published courses yet'
    : `${completedCourses} of ${coursesText(totalCourses)}`;
}

export function toRow(learner: PathLearner): PathLearnerRow {
  const { completedAt, completedCourses, totalCourses, dueAt } = learner;
  return {
    key: learner.userId,
    name: shownName(learner),
    progress: progressOf(learner),
    doneOn: completedAt === null ? null : readableDate(completedAt),
    share: totalCourses === 0 ? 0 : completedCourses / totalCourses,
    due: dueAt === null ? null : readableDate(dueAt),
    overdue: learner.overdue,
    given: readableDate(learner.assignedAt),
  };
}
