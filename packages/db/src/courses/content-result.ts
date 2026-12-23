import { sql } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import { type AttemptState, changeAttempt, RETURNING_ATTEMPT } from './attempt-state.js';

/** How far a package says its learner is. */
export interface ContentResult {
  completed: boolean;
  /** Share done, when the content says. */
  progress: number | null;
  totalTimeSeconds: number;
}

/**
 * Only up: progress, time and completion never go back, whatever the content reports later. Its
 * clock is its own, so no more time counts than has passed since the attempt began.
 */
export function saveContentResult(
  tx: Transaction,
  attemptId: string,
  result: ContentResult,
): Promise<AttemptState | undefined> {
  const share = result.completed ? 1 : (result.progress ?? 0);
  return changeAttempt(
    tx,
    sql`update attempts set
          progress = greatest(attempts.progress, ${share}::float8),
          time_spent_seconds = greatest(attempts.time_spent_seconds, least(
            ${result.totalTimeSeconds}::float8,
            extract(epoch from now() - attempts.started_at)::float8)),
          last_activity_at = greatest(attempts.last_activity_at, now()),
          completed_at = coalesce(attempts.completed_at,
            case when ${result.completed}::boolean then now() end)
        where attempts.id = ${attemptId}
        ${RETURNING_ATTEMPT}`,
  );
}
