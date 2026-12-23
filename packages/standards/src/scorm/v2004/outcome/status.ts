import { type CompletionStatus, type SuccessStatus } from '../vocabulary.js';

/** The parts of the state and of the launch the status rules read. */
export interface StatusInput {
  completionStatus: CompletionStatus;
  successStatus: SuccessStatus;
  progressMeasure: string | null;
  score: { scaled: string | null };
}

export interface StatusRules {
  /** `cmi.completion_threshold`, or null when the manifest defines none. */
  completionThreshold?: number | null;
  /** `cmi.scaled_passing_score`, or null when the manifest defines none. */
  scaledPassingScore?: number | null;
}

/**
 * `cmi.completion_status` as the LMS reports it (RTE 4.2.4, table 4.2.4.1a; REQ_59.5.1 to
 * 59.5.4). With a completion threshold the LMS decides: completed when the progress measure
 * reaches it, incomplete when it does not, unknown while no progress measure is set. Without
 * one, the value the SCO set stands.
 */
export function scorm2004CompletionStatus(
  state: StatusInput,
  rules: StatusRules,
): CompletionStatus {
  const threshold = rules.completionThreshold ?? null;
  if (threshold === null) {
    return state.completionStatus;
  }
  if (state.progressMeasure === null) {
    return 'unknown';
  }
  return Number(state.progressMeasure) >= threshold ? 'completed' : 'incomplete';
}

/**
 * `cmi.success_status` as the LMS reports it (RTE 4.2.22, table 4.2.22.1a; REQ_77.5.1 to
 * 77.5.4). With a scaled passing score the LMS decides: passed when the scaled score reaches
 * it, failed when it does not, unknown while no scaled score is set. Without one, the value
 * the SCO set stands.
 */
export function scorm2004SuccessStatus(state: StatusInput, rules: StatusRules): SuccessStatus {
  const passingScore = rules.scaledPassingScore ?? null;
  if (passingScore === null) {
    return state.successStatus;
  }
  if (state.score.scaled === null) {
    return 'unknown';
  }
  return Number(state.score.scaled) >= passingScore ? 'passed' : 'failed';
}
