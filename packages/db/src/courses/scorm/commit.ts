import { eq, sql } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import {
  ATTEMPT_COLUMNS,
  type AttemptRow,
  type AttemptState,
  toAttemptState,
} from '../attempt-state.js';
import { type ContentResult, saveContentResult } from '../content-result.js';
import { rowsOf } from '../raw.js';
import {
  findScormSession,
  holdLaunched,
  type ScormAddress,
  type ScormRefusal,
  type ScormSession,
} from './session.js';

const { scormAttempts } = schema;

/** What a commit made of the content's data, in terms that fit both SCORM versions. */
export interface ScormResult extends ContentResult {
  /** Unknown too when the content was only given it back from an earlier round. */
  success: 'passed' | 'failed' | 'unknown';
  scoreRaw: number | null;
  scoreScaled: number | null;
  /** Whether the content itself said in this round that it is done, or how it went. */
  settled: boolean;
  /** Time of a session still open that is not in the total, because the content reports none. */
  unreportedSeconds: number;
}

type Ran =
  | { status: 'ran'; state: unknown; base: unknown; result: ScormResult }
  | { status: 'refused' | 'too_large' };

export interface ScormCommit extends ScormAddress {
  /** The page that sends it, as `openScormPage` counted it. */
  page: number;
  /** The place of the first call sent, in the whole session. Calls sent before are skipped. */
  from: number;
  count: number;
  finish: boolean;
  /** Runs the calls from `skip` on over the session, or says why it cannot. */
  run: (session: ScormSession, skip: number) => Ran;
}

/** `gap`: calls before these never came. `ended`: the session finished, so nothing can follow. */
export type ScormCommitResult =
  | { status: 'stored'; attempt: AttemptState; applied: number; finished: boolean }
  | { status: ScormRefusal | 'gap' | 'ended' | 'refused' | 'too_large' };

interface Next {
  state: unknown;
  base: unknown;
  result: ScormResult;
  applied: number;
  finished: boolean;
}

/**
 * Score and verdict are kept together, so neither is read with the other of another round. Once an
 * attempt is completed, the result of its last finished round stands until a new round has one.
 */
function newlyReported(
  { completed, kept }: ScormSession,
  { success, scoreRaw, scoreScaled, settled }: ScormResult,
): ScormSession['kept'] | undefined {
  if (completed && !settled) {
    return undefined;
  }
  const noScore = scoreRaw === null && scoreScaled === null;
  const sameScore = scoreRaw === kept.scoreRaw && scoreScaled === kept.scoreScaled;
  return success === 'unknown' && (noScore || sameScore)
    ? undefined
    : { success, scoreRaw, scoreScaled };
}

async function saveRun(tx: Transaction, session: ScormSession, next: Next): Promise<void> {
  await tx
    .update(scormAttempts)
    .set({
      base: next.base,
      live: next.state,
      applied: next.applied,
      finished: next.finished,
      unreportedSeconds: next.result.unreportedSeconds,
      ...newlyReported(session, next.result),
    })
    .where(eq(scormAttempts.attemptId, session.attemptId));
}

async function attemptNow(tx: Transaction, attemptId: string): Promise<AttemptState> {
  const [row] = await rowsOf<AttemptRow>(
    tx,
    sql`select ${ATTEMPT_COLUMNS} from attempts where attempts.id = ${attemptId}`,
  );
  return toAttemptState(row);
}

/**
 * Stores what a session's content did since the last commit. A commit that comes again, or
 * overlaps one that got through, adds only the calls that are new.
 */
export async function commitScorm(db: Database, commit: ScormCommit): Promise<ScormCommitResult> {
  return db.transaction(async (tx) => {
    await holdLaunched(tx, commit.tokenHash);
    const found = await findScormSession(tx, commit);
    return found.status === 'open' ? applyCommit(tx, found.session, commit) : found;
  });
}

async function applyCommit(
  tx: Transaction,
  session: ScormSession,
  commit: ScormCommit,
): Promise<ScormCommitResult> {
  if (commit.page !== session.page) {
    return { status: 'superseded' };
  }
  if (commit.from > session.applied) {
    return { status: 'gap' };
  }
  const applied = Math.max(session.applied, commit.from + commit.count);
  const nothingNew = applied === session.applied;
  if (nothingNew && (session.finished || !commit.finish)) {
    const attempt = await attemptNow(tx, session.attemptId);
    return { status: 'stored', attempt, applied, finished: session.finished };
  }
  if (session.finished) {
    return { status: 'ended' };
  }
  const ran = commit.run(session, session.applied - commit.from);
  if (ran.status !== 'ran') {
    return ran;
  }
  const { state, base, result } = ran;
  const finished = commit.finish;
  await saveRun(tx, session, { state, base, result, applied, finished });
  const attempt = await saveContentResult(tx, session.attemptId, {
    ...result,
    totalTimeSeconds: session.secondsBefore + result.totalTimeSeconds + result.unreportedSeconds,
  });
  return { status: 'stored', attempt: attempt as AttemptState, applied, finished };
}
