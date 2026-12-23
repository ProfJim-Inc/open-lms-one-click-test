import { isIdentifier, isRealInRange } from '../datatypes.js';
import { isDuration } from '../duration.js';
import {
  AUDIO_CAPTIONING,
  COMPLETION_STATUSES,
  EXITS,
  INTERACTION_TYPES,
  SUCCESS_STATUSES,
} from '../vocabulary.js';
import { RECORDS } from './limits.js';
import { parseNavRequest } from './nav-request.js';
import { isStateTooLong, MAX_STATE_LENGTH } from './state-limit.js';
import { type Scorm2004AttemptState } from './types.js';

type Check = (value: unknown) => boolean;
type Shape = Readonly<Record<string, Check>>;

const isText: Check = (value) => typeof value === 'string';
const isFlag: Check = (value) => typeof value === 'boolean';
const nullOr =
  (check: Check): Check =>
  (value) =>
    value === null || check(value);
const textThat =
  (test: (value: string) => boolean): Check =>
  (value) =>
    typeof value === 'string' && test(value);
const oneOf = (values: readonly string[]): Check => textThat((value) => values.includes(value));
const realIn = (min: number, max: number): Check =>
  textThat((value) => isRealInRange(value, min, max));
const listOf =
  (item: Check, limit: number): Check =>
  (value) =>
    Array.isArray(value) && value.length <= limit && value.every(item);

/** The first field of a record that fails its check, or '' when the value is no record at all. */
function firstWrong(value: unknown, shape: Shape): string | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return '';
  }
  const fields = value as Record<string, unknown>;
  return Object.keys(shape).find((key) => shape[key]?.(fields[key]) !== true);
}

const record =
  (shape: Shape): Check =>
  (value) =>
    firstWrong(value, shape) === undefined;

const text = nullOr(isText);
const number = nullOr(realIn(-Infinity, Infinity));
const measure = nullOr(realIn(0, 1));
const duration = textThat(isDuration);
const atLeastZero = realIn(0, Infinity);

const SCORE = record({ scaled: nullOr(realIn(-1, 1)), raw: number, min: number, max: number });

const COMMENT = record({ comment: text, location: text, timestamp: text });

const OBJECTIVE = record({
  id: textThat(isIdentifier),
  score: SCORE,
  successStatus: oneOf(SUCCESS_STATUSES),
  completionStatus: oneOf(COMPLETION_STATUSES),
  progressMeasure: measure,
  description: text,
});

const INTERACTION = record({
  id: textThat(isIdentifier),
  type: nullOr(oneOf(INTERACTION_TYPES)),
  objectives: listOf(isText, RECORDS.interactionObjectives),
  timestamp: text,
  correctResponses: listOf(isText, RECORDS.correctResponses),
  weighting: number,
  learnerResponse: text,
  result: text,
  latency: nullOr(duration),
  description: text,
});

const PREFERENCE = record({
  audioLevel: atLeastZero,
  language: isText,
  deliverySpeed: atLeastZero,
  audioCaptioning: oneOf(AUDIO_CAPTIONING),
});

const STATE: Shape = {
  completionStatus: oneOf(COMPLETION_STATUSES),
  successStatus: oneOf(SUCCESS_STATUSES),
  score: SCORE,
  progressMeasure: measure,
  location: text,
  suspendData: text,
  totalTime: duration,
  sessionTime: nullOr(duration),
  exit: oneOf(EXITS),
  terminated: isFlag,
  commentsFromLearner: listOf(COMMENT, RECORDS.commentsFromLearner),
  objectives: listOf(OBJECTIVE, RECORDS.objectives),
  interactions: listOf(INTERACTION, RECORDS.interactions),
  preference: PREFERENCE,
  navRequest: textThat((value) => parseNavRequest(value) !== undefined),
};

/** What makes a value no stored state, or undefined when nothing does. */
function problemWith(value: unknown): string | undefined {
  const wrong = firstWrong(value, STATE);
  if (wrong !== undefined) {
    return wrong === '' ? 'it is not an object' : `"${wrong}" is missing or not valid`;
  }
  return isStateTooLong(value as Scorm2004AttemptState)
    ? `it holds more than one attempt can, which is ${MAX_STATE_LENGTH} characters`
    : undefined;
}

/**
 * True when a value has the shape, the vocabularies and the number ranges of a state this
 * library stores, and is within its limit. Use it on what a player sends to be stored, and on
 * what comes back from a database before a launch.
 */
export function isScorm2004AttemptState(value: unknown): value is Scorm2004AttemptState {
  return problemWith(value) === undefined;
}

/**
 * A stored state reaches content through GetValue, so one that is not a state is refused here,
 * at launch, where the host sees it. Nothing stored is fine: that is a first launch.
 */
export function checkStoredState(stored: unknown): void {
  const problem = stored === null || stored === undefined ? undefined : problemWith(stored);
  if (problem !== undefined) {
    throw new RangeError(`The stored state is not a SCORM 2004 attempt state: ${problem}`);
  }
}
