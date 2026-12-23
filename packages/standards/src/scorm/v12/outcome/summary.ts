import { type ScormOutcome, type ScormSuccess, scaledFromRange } from '../../shared/outcome.js';
import { resolveSettings } from '../runtime/settings.js';
import {
  type Scorm12AttemptState,
  type Scorm12LaunchSettings,
  type Scorm12Score,
} from '../runtime/types.js';
import { timespanToSeconds } from '../timespan.js';
import { type LessonStatus } from '../vocabulary.js';

export type Scorm12Success = ScormSuccess;

/**
 * What an LMS records for a SCORM 1.2 attempt. `completed` is true for `passed`, `failed` and
 * `completed`; `scoreScaled` is 0 to 1; `resumable` is true when the content exited with
 * `suspend`.
 */
export interface Scorm12Outcome extends ScormOutcome {
  lessonStatus: LessonStatus;
}

const DEFAULT_MIN = 0;
const DEFAULT_MAX = 100;

function numberOr(value: string, fallback: number): number {
  return value === '' ? fallback : Number(value);
}

function scaledScore(score: Scorm12Score): number | null {
  if (score.raw === '') {
    return null;
  }
  return scaledFromRange(
    Number(score.raw),
    numberOr(score.min, DEFAULT_MIN),
    numberOr(score.max, DEFAULT_MAX),
  );
}

function successOf(status: LessonStatus): Scorm12Success {
  return status === 'passed' || status === 'failed' ? status : 'unknown';
}

/**
 * Turns a state into the result to record. Give it the state after `finishScorm12Attempt`
 * (or the snapshot from the finishing commit): pending session time is not counted here.
 */
export function summariseScorm12Attempt(
  state: Scorm12AttemptState,
  settings: Scorm12LaunchSettings,
): Scorm12Outcome {
  const { credit, mode } = resolveSettings(settings);
  const success = successOf(state.lessonStatus);
  return {
    lessonStatus: state.lessonStatus,
    completed: success !== 'unknown' || state.lessonStatus === 'completed',
    success,
    scoreRaw: state.score.raw === '' ? null : Number(state.score.raw),
    scoreScaled: scaledScore(state.score),
    totalTimeSeconds: timespanToSeconds(state.totalTime),
    resumable: state.exit === 'suspend',
    countsForCredit: credit === 'credit' && mode === 'normal',
  };
}
