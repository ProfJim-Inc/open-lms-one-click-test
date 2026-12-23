import { sql, type SQL } from 'drizzle-orm';
import { enrolments } from '../schema.js';
import { type AttemptState } from './attempt-state.js';
import { type EnrolmentRow } from './enrolments.js';
import { attemptStateOf } from './my-course.js';
import { timeText } from './raw.js';

/** The last enrolment of a page. `at` is its enrolment time as text, to the microsecond. */
export interface EnrolmentKey {
  at: string;
  id: string;
}

export const enrolledAtText = timeText(sql`${enrolments.createdAt}`);

export const beyond = (after: EnrolmentKey | undefined, direction: '<' | '>'): SQL | undefined =>
  after
    ? sql`(${enrolments.createdAt}, ${enrolments.id}) ${sql.raw(direction)} (${after.at}::timestamptz, ${after.id}::uuid)`
    : undefined;

/** How far one enrolment is. A removed one keeps what it had recorded. */
export interface EnrolmentProgress {
  enrolmentId: string;
  enrolledAt: Date;
  removedAt: Date | null;
  completedAt: Date | null;
  attempt: AttemptState | null;
}

interface EnrolmentWithAttempt {
  enrolment: EnrolmentRow;
  attempt: Parameters<typeof attemptStateOf>[0];
}

export const progressOf = ({ enrolment, attempt }: EnrolmentWithAttempt): EnrolmentProgress => ({
  enrolmentId: enrolment.id,
  enrolledAt: enrolment.createdAt,
  removedAt: enrolment.removedAt,
  completedAt: enrolment.completedAt,
  attempt: attemptStateOf(attempt),
});
