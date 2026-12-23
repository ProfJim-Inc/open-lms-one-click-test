export type ScormSuccess = 'passed' | 'failed' | 'unknown';

/**
 * What an LMS records for an attempt, in terms that do not depend on the SCORM version. The
 * SCORM 1.2 and SCORM 2004 summaries both have these fields, so both are stored the same way.
 */
export interface ScormOutcome {
  /** True when the learner went through the content. */
  completed: boolean;
  success: ScormSuccess;
  scoreRaw: number | null;
  /**
   * The score as a fraction: 0 to 1 in SCORM 1.2, -1 to 1 in SCORM 2004. Null when the content
   * gave nothing it can be taken from.
   */
  scoreScaled: number | null;
  totalTimeSeconds: number;
  /**
   * True when the content asked to be resumed: it exited with `suspend`, or in SCORM 2004 it
   * asked for a Suspend All.
   */
  resumable: boolean;
  /** False in browse or review mode and for no-credit launches. */
  countsForCredit: boolean;
}

const SIGNIFICANT_DIGITS = 12;

/** Where a raw score lies between min and max, or null when they do not give a usable range. */
export function scaledFromRange(raw: number, min: number, max: number): number | null {
  if (max <= min || raw < min || raw > max) {
    return null;
  }
  // 33.3 / 100 is 0.33299999999999996 in floating point; twelve digits is plenty for a score.
  return Number(((raw - min) / (max - min)).toPrecision(SIGNIFICANT_DIGITS));
}
