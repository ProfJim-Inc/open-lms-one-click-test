import {
  type ScormOutcome,
  type ScormSuccess,
  scaledFromRange,
} from '../../scorm/shared/outcome.js';
import { refuse } from '../launch/input.js';
import { type MoveOn } from '../vocabulary.js';
import { cmi5AuSatisfied } from './satisfaction.js';
import { type Cmi5AuRecord, type Cmi5Registration, type Cmi5Score } from './types.js';

const PERCENT = 100;

/** What an LMS records for one AU of a registration, in the same shape as the SCORM summaries. */
export interface Cmi5Outcome extends ScormOutcome {
  satisfied: boolean;
  waived: boolean;
  moveOn: MoveOn;
  /** 0 to 1: 1 once completed, else the latest progress extension (9.5.5.1), else null. */
  progress: number | null;
}

function successOf(record: Cmi5AuRecord): ScormSuccess {
  if (record.passed !== null || record.waived !== null) {
    return 'passed';
  }
  return record.failed === null ? 'unknown' : 'failed';
}

function scaledOf(score: Cmi5Score | null): number | null {
  if (score === null) {
    return null;
  }
  if (score.scaled !== null) {
    return score.scaled;
  }
  return score.raw !== null && score.min !== null && score.max !== null
    ? scaledFromRange(score.raw, score.min, score.max)
    : null;
}

function progressOf(record: Cmi5AuRecord, completed: boolean): number | null {
  if (completed) {
    return 1;
  }
  return record.progress === null ? null : record.progress / PERCENT;
}

/**
 * The outcome of one AU. The score is the passed statement's, else the latest failed one's. cmi5 has
 * no suspend, so `resumable` is false: the AU keeps its own state for the registration. It counts for
 * credit once a Normal session was launched or the AU was waived (10.2.2).
 */
export function summariseCmi5Au(registration: Cmi5Registration, publisherId: string): Cmi5Outcome {
  const record = registration.aus.find((candidate) => candidate.publisherId === publisherId);
  if (record === undefined) {
    refuse(`The registration has no AU "${publisherId}".`);
  }
  const completed = record.completedAt !== null || record.waived !== null;
  const score = record.passed === null ? (record.failed?.score ?? null) : record.passed.score;
  return {
    completed,
    success: successOf(record),
    scoreRaw: score?.raw ?? null,
    scoreScaled: scaledOf(score),
    totalTimeSeconds: record.totalSeconds,
    resumable: false,
    countsForCredit: record.normalSessions > 0 || record.waived !== null,
    satisfied: cmi5AuSatisfied(record),
    waived: record.waived !== null,
    moveOn: record.moveOn,
    progress: progressOf(record, completed),
  };
}
