import { type ScormOutcome, scaledFromRange } from '../../shared/outcome.js';
import { durationToSeconds } from '../duration.js';
import { resolveSettings, statusRules } from '../runtime/settings.js';
import {
  type Scorm2004AttemptState,
  type Scorm2004LaunchSettings,
  type Scorm2004Score,
} from '../runtime/types.js';
import { type CompletionStatus, type SuccessStatus } from '../vocabulary.js';
import { scorm2004AttemptEnded, scorm2004Suspended } from './attempt.js';
import { scorm2004CompletionStatus, scorm2004SuccessStatus } from './status.js';

/**
 * What an LMS records for a SCORM 2004 attempt. `completed` is true when the completion status
 * is `completed`: passing does not imply it, because SCORM 2004 keeps the two apart.
 * `scoreScaled` is -1 to 1.
 */
export interface Scorm2004Outcome extends ScormOutcome {
  /** As the LMS decides it: see `scorm2004CompletionStatus`. */
  completionStatus: CompletionStatus;
  /** As the LMS decides it: see `scorm2004SuccessStatus`. */
  successStatus: SuccessStatus;
  progressMeasure: number | null;
  /**
   * True when the attempt is over: the SCO called Terminate without asking to be suspended (by
   * `cmi.exit` or a Suspend All), so
   * the next launch starts a new attempt with new data.
   */
  attemptEnded: boolean;
}

const DEFAULT_MIN = 0;

function numberOrNull(value: string | null): number | null {
  return value === null ? null : Number(value);
}

/**
 * `cmi.score.scaled` when the SCO set it, and otherwise the raw score placed between min and max.
 * Null without a max: only SCORM 1.2 says that a raw score is out of 100.
 */
function scaledScore(score: Scorm2004Score): number | null {
  if (score.scaled !== null || score.raw === null || score.max === null) {
    return numberOrNull(score.scaled);
  }
  return scaledFromRange(
    Number(score.raw),
    numberOrNull(score.min) ?? DEFAULT_MIN,
    Number(score.max),
  );
}

/**
 * Turns a state into the result to record. Give it the state after `finishScorm2004Attempt`
 * (or the snapshot from the terminating commit): pending session time is not counted here.
 *
 * Throws a RangeError for settings the run-time would refuse.
 */
export function summariseScorm2004Attempt(
  state: Scorm2004AttemptState,
  settings: Scorm2004LaunchSettings,
): Scorm2004Outcome {
  const resolved = resolveSettings(settings);
  const rules = statusRules(resolved);
  const completionStatus = scorm2004CompletionStatus(state, rules);
  const successStatus = scorm2004SuccessStatus(state, rules);
  return {
    completionStatus,
    successStatus,
    progressMeasure: numberOrNull(state.progressMeasure),
    completed: completionStatus === 'completed',
    success: successStatus,
    scoreRaw: numberOrNull(state.score.raw),
    scoreScaled: scaledScore(state.score),
    totalTimeSeconds: durationToSeconds(state.totalTime),
    resumable: scorm2004Suspended(state),
    attemptEnded: scorm2004AttemptEnded(state),
    countsForCredit: resolved.credit === 'credit' && resolved.mode === 'normal',
  };
}
