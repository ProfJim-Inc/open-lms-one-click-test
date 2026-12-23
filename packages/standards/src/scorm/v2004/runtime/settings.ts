import { plainDecimal } from '../../shared/decimal.js';
import { isIdentifier } from '../datatypes.js';
import { isDuration } from '../duration.js';
import { type Credit, type Mode, type TimeLimitAction } from '../vocabulary.js';
import { RECORDS, TEXT } from './limits.js';
import {
  type Scorm2004Comment,
  type Scorm2004LaunchSettings,
  type Scorm2004Navigation,
} from './types.js';

/** A number the SCO reads as text and the LMS compares as a number. Both are the same value. */
export interface Served {
  number: number;
  text: string;
}

/** Launch settings with the defaults filled in and the values checked. */
export interface ResolvedSettings {
  learnerId: string;
  learnerName: string;
  mode: Mode;
  credit: Credit;
  completionThreshold: Served | null;
  scaledPassingScore: Served | null;
  maxTimeAllowed: string | null;
  timeLimitAction: TimeLimitAction;
  launchData: string | null;
  commentsFromLms: Scorm2004Comment[];
  objectiveIds: string[];
  navigation: Scorm2004Navigation;
  maxSuspendDataLength: number;
}

function served(value: number | null | undefined, min: number, name: string): Served | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (!Number.isFinite(value) || value < min || value > 1) {
    throw new RangeError(`The ${name} must be a number from ${min} to 1, got ${String(value)}`);
  }
  // Not rounded: a measure equal to the threshold must pass (tables 4.2.4.1a and 4.2.22.1a).
  const text = plainDecimal(value);
  return { number: Number(text), text };
}

function maxTimeAllowedOf(settings: Scorm2004LaunchSettings): string | null {
  const value = settings.maxTimeAllowed ?? null;
  if (value !== null && !isDuration(value)) {
    throw new RangeError(`The max time allowed must be a duration such as PT45M, got "${value}"`);
  }
  return value;
}

function objectiveIdsOf(settings: Scorm2004LaunchSettings): string[] {
  const ids = [...(settings.objectiveIds ?? [])];
  if (ids.length > RECORDS.objectives) {
    throw new RangeError(`There can be at most ${RECORDS.objectives} objective ids`);
  }
  if (!ids.every(isIdentifier) || new Set(ids).size !== ids.length) {
    throw new RangeError('The objective ids must be identifiers, each given once');
  }
  return ids;
}

function suspendDataLengthOf(settings: Scorm2004LaunchSettings): number {
  const length = settings.maxSuspendDataLength ?? TEXT.suspendData;
  if (!Number.isSafeInteger(length) || length < TEXT.suspendData) {
    throw new RangeError(
      `The suspend data limit must be a whole number of at least ${TEXT.suspendData}, got ${String(length)}`,
    );
  }
  return length;
}

/** Throws a RangeError when a setting cannot be served to content. */
export function resolveSettings(settings: Scorm2004LaunchSettings): ResolvedSettings {
  const mode = settings.mode ?? 'normal';
  return {
    learnerId: settings.learnerId,
    learnerName: settings.learnerName,
    mode,
    // RTE 4.2.16.1, table 4.2.16.1a: browse and review are always no-credit.
    credit: mode === 'normal' ? (settings.credit ?? 'credit') : 'no-credit',
    completionThreshold: served(settings.completionThreshold, 0, 'completion threshold'),
    scaledPassingScore: served(settings.scaledPassingScore, -1, 'scaled passing score'),
    maxTimeAllowed: maxTimeAllowedOf(settings),
    timeLimitAction: settings.timeLimitAction ?? 'continue,no message',
    launchData: settings.launchData ?? null,
    commentsFromLms: (settings.commentsFromLms ?? []).map((comment) => ({
      comment: comment.comment ?? null,
      location: comment.location ?? null,
      timestamp: comment.timestamp ?? null,
    })),
    objectiveIds: objectiveIdsOf(settings),
    navigation: { ...settings.navigation },
    maxSuspendDataLength: suspendDataLengthOf(settings),
  };
}

/** The two values the status rules read, as numbers. */
export function statusRules(settings: ResolvedSettings): {
  completionThreshold: number | null;
  scaledPassingScore: number | null;
} {
  return {
    completionThreshold: settings.completionThreshold?.number ?? null,
    scaledPassingScore: settings.scaledPassingScore?.number ?? null,
  };
}
