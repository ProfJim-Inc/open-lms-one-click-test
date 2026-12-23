import { type Statement } from '../../xapi/statement/types.js';
import { type Cmi5Actor } from '../launch/actor.js';
import { type Cmi5Verb, type LaunchMode, type MoveOn } from '../vocabulary.js';

/** A judged result as the AU reported it (9.5.1). */
export interface Cmi5Score {
  scaled: number | null;
  raw: number | null;
  min: number | null;
  max: number | null;
}

/** What one AU has reached in one registration. Plain JSON, like every type here. */
export interface Cmi5AuRecord {
  publisherId: string;
  activityId: string;
  /** The values of the latest launch data, which may differ from the course structure (10.2.4, 10.2.5). */
  moveOn: MoveOn;
  masteryScore: number | null;
  /** Statement timestamps. */
  completedAt: string | null;
  passed: { at: string; score: Cmi5Score | null } | null;
  /** The latest failed statement. */
  failed: { at: string; score: Cmi5Score | null } | null;
  waived: { at: string; reason: string } | null;
  /** The latest progress extension that was a whole number from 0 to 100 (9.5.5.1). */
  progress: number | null;
  /** Sessions launched in Normal mode. */
  normalSessions: number;
  /** Durations of terminated and abandoned sessions (9.5.4). */
  totalSeconds: number;
}

export type Cmi5SessionPhase = 'launched' | 'initialized' | 'terminated' | 'abandoned';

/** One AU launch session (9.6.3.1). LMS clock times are `...ReceivedAt`; the rest are AU timestamps. */
export interface Cmi5Session {
  sessionId: string;
  publisherId: string;
  activityId: string;
  launchMode: LaunchMode;
  launchedAt: string;
  phase: Cmi5SessionPhase;
  /** The cmi5 defined verbs the AU used in this session, in order. */
  verbs: Cmi5Verb[];
  initializedAt: string | null;
  terminatedAt: string | null;
  /** The latest timestamp of the session's statements: terminated must not be before it (9.3). */
  latestAt: string | null;
  terminatedReceivedAt: string | null;
  lastReceivedAt: string | null;
}

/**
 * Everything the cmi5 rules know about one registration (a learner's enrolment in a course). Every
 * change returns `revision + 1`: store it only if the stored revision is still the one read, so two
 * parallel requests cannot both pass a rule such as "no verb twice".
 */
export interface Cmi5Registration {
  registration: string;
  actor: Cmi5Actor;
  /** The base of the LMS's activity ids for this course import (see cmi5ActivityId). */
  activityIdBase: string;
  aus: Cmi5AuRecord[];
  /** The active session, or the last one. A new launch abandons an active one (9.3.6). */
  session: Cmi5Session | null;
  /** The LMS object ids of the blocks and course already given a satisfied statement (9.3.9). */
  satisfied: string[];
  revision: number;
}

export type Cmi5StatementKind = 'defined' | 'allowed' | 'not-allowed';

export type Cmi5RuleCode =
  | 'not-cmi5'
  | 'not-a-cmi5-verb'
  | 'lms-only-verb'
  | 'voiding-not-allowed'
  | 'other-actor'
  | 'missing-id'
  | 'missing-timestamp'
  | 'not-utc'
  | 'missing-template'
  | 'no-session'
  | 'other-object'
  | 'mode-forbids-verb'
  | 'score-not-allowed'
  | 'invalid-score'
  | 'success-mismatch'
  | 'completion-mismatch'
  | 'missing-duration'
  | 'move-on-category'
  | 'mastery-score'
  | 'not-initialized'
  | 'before-initialized'
  | 'duplicate-verb'
  | 'passed-and-failed'
  | 'after-terminated'
  | 'terminated-not-last'
  | 'session-ended'
  | 'completed-twice'
  | 'passed-twice'
  | 'failed-after-passed';

/** Why a statement is refused. 400 for statements that break a rule, 403 for ones the AU may not send. */
export interface Cmi5RuleProblem {
  /** The statement's place in the batch. */
  index: number;
  code: Cmi5RuleCode;
  /** The cmi5 clause, as `cmi5 9.3`. */
  clause: string;
  message: string;
  status: 400 | 403;
}

export interface Cmi5Clock {
  /** Milliseconds since 1970, LMS clock. */
  now: number;
  /** New statement and session ids. Default: random UUIDs. */
  newId?: () => string;
}

export interface Cmi5LmsResult {
  registration: Cmi5Registration;
  /** The statements the LMS must now record in its LRS, in order. */
  statements: Statement[];
}
