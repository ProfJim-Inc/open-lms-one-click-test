import { plainDecimal } from '../../shared/decimal.js';
import { isTimespan } from '../datatypes.js';
import { type Credit, type LessonMode } from '../vocabulary.js';
import { type Scorm12LaunchSettings } from './types.js';

const MAX_MASTERY_SCORE = 100;

/** Launch settings with the defaults filled in and the optional values checked. */
export interface ResolvedSettings {
  learnerId: string;
  learnerName: string;
  credit: Credit;
  mode: LessonMode;
  /** The number the served text stands for, so content and the finish rule agree. */
  masteryScore: number | null;
  /** As served in `cmi.student_data.mastery_score`. Empty when there is none. */
  masteryScoreText: string;
  maxTimeAllowed: string;
  timeLimitAction: string;
  launchData: string;
  commentsFromLms: string;
}

function masteryScoreOf(settings: Scorm12LaunchSettings): number | null {
  const score = settings.masteryScore ?? null;
  if (score === null) {
    return null;
  }
  if (!Number.isFinite(score) || score < 0 || score > MAX_MASTERY_SCORE) {
    throw new RangeError(`The mastery score must be a number from 0 to 100, got ${String(score)}`);
  }
  return score;
}

function maxTimeAllowedOf(settings: Scorm12LaunchSettings): string {
  const value = settings.maxTimeAllowed ?? '';
  if (value !== '' && !isTimespan(value)) {
    throw new RangeError(`The max time allowed must look like HHHH:MM:SS.SS, got "${value}"`);
  }
  return value;
}

export function resolveSettings(settings: Scorm12LaunchSettings): ResolvedSettings {
  const mastery = masteryScoreOf(settings);
  const masteryScoreText = mastery === null ? '' : plainDecimal(mastery);
  return {
    learnerId: settings.learnerId,
    learnerName: settings.learnerName,
    // Browse is a preview and review comes after grading (RTE 3.4.4, cmi.core.lesson_mode).
    credit: (settings.mode ?? 'normal') === 'normal' ? (settings.credit ?? 'credit') : 'no-credit',
    mode: settings.mode ?? 'normal',
    masteryScore: mastery === null ? null : Number(masteryScoreText),
    masteryScoreText,
    maxTimeAllowed: maxTimeAllowedOf(settings),
    timeLimitAction: settings.timeLimitAction ?? '',
    launchData: settings.launchData ?? '',
    commentsFromLms: settings.commentsFromLms ?? '',
  };
}
