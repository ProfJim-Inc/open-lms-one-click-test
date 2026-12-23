import { type Context } from './element.js';
import { ERROR, type Outcome, refused } from './errors.js';
import { copyState } from './state.js';
import { type Scorm2004AttemptState } from './types.js';
import { charactersIn } from './values.js';

/**
 * The most characters one attempt holds, in all its values together. Each SPM is the least an
 * LMS must keep (RTE 4.1.1.7), and a SCO may use them all in one attempt: 250 interactions with
 * their responses (RTE 4.2.9), 100 objectives (4.2.17), 250 comments (4.2.2), the location
 * (4.2.14) and the suspend data (4.2.23) come to a little under 124 million characters.
 */
export const MAX_STATE_LENGTH = 125_000_000;

// The LMS changes these when a session ends or the next one starts, and a full attempt must
// still end and open again. Each has its own small limit.
const NOT_COUNTED: ReadonlySet<string> = new Set([
  'totalTime',
  'sessionTime',
  'exit',
  'navRequest',
]);

// An attempt with every record the LMS keeps has about 100,000 values. A state in memory that
// refers to itself never runs out of them, so past this many it is refused.
const MOST_VALUES = 250_000;

/** Infinite when the state holds more values than an attempt can. */
function textIn(state: Scorm2004AttemptState, measure: (text: string) => number): number {
  const waiting: unknown[] = Object.entries(state)
    .filter(([name]) => !NOT_COUNTED.has(name))
    .map(([, value]) => value as unknown);
  let total = 0;
  let found = waiting.length;
  while (waiting.length > 0) {
    const value = waiting.pop();
    if (typeof value === 'string') {
      total += measure(value);
    } else if (typeof value === 'object' && value !== null) {
      const inner: unknown[] = Object.values(value);
      found += inner.length;
      if (found > MOST_VALUES) {
        return Infinity;
      }
      inner.forEach((one) => waiting.push(one));
    }
  }
  return total;
}

/** The characters in the values of a state, as the limit counts them. */
export function stateLength(state: Scorm2004AttemptState): number {
  return textIn(state, charactersIn);
}

/** The code units in a state: quick to count, and never fewer than its characters. */
function unitsIn(state: Scorm2004AttemptState): number {
  return textIn(state, (text) => text.length);
}

/** Characters are counted one by one only when the quick count is too high. */
export function isStateTooLong(state: Scorm2004AttemptState): boolean {
  return unitsIn(state) > MAX_STATE_LENGTH && stateLength(state) > MAX_STATE_LENGTH;
}

// More than the text a new record starts with, such as its two statuses.
const NEW_RECORD_LENGTH = 50;

/**
 * Makes a change that stores at most `value`. One that might not fit is made to a copy, and the
 * copy is kept only when it is within the limit. A change that does not fit is error 351, the one
 * for a failure with no error of its own (REQ_7.11), and leaves the state as it was.
 *
 * Measuring takes time in a long attempt, so the room it finds is remembered, and used up by the
 * full length of every value until there might be none left.
 */
export function withinStateLimit(
  context: Context,
  value: string,
  change: (target: Context) => Outcome<string>,
): Outcome<string> {
  const needed = value.length + NEW_RECORD_LENGTH;
  if (context.room !== undefined && context.room >= needed) {
    context.room -= needed;
    return change(context);
  }
  const trial = { ...context, state: copyState(context.state) };
  const outcome = change(trial);
  if (!outcome.ok) {
    return outcome;
  }
  if (isStateTooLong(trial.state)) {
    return refused(
      ERROR.setFailure,
      `does not fit: this LMS keeps at most ${MAX_STATE_LENGTH} characters for one attempt`,
    );
  }
  context.state = trial.state;
  context.room = MAX_STATE_LENGTH - unitsIn(trial.state);
  return outcome;
}
