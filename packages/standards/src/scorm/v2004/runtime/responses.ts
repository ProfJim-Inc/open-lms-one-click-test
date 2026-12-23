import { type InteractionType } from '../vocabulary.js';
import { ITEMS, TEXT } from './limits.js';
import { flags, list, orEmpty, pair, range, rangeOr, sameSet, set, step } from './patterns.js';
import { type Reader, localized, oneOf, real, shortIdentifier, text } from './values.js';

type Readers = Readonly<Record<InteractionType, Reader>>;

const CASE = 'case_matters';
const ORDER = 'order_matters';

const trueFalse = oneOf(['true', 'false']);
const choice = set(shortIdentifier, ITEMS.choice);
const matching = list(pair(shortIdentifier, shortIdentifier), ITEMS.matching);
// RTE 4.2.9.1 and 4.2.9.2 allow zero or more ids in both, as for choice.
const sequencing = orEmpty(list(shortIdentifier, ITEMS.sequencing));
const answer = text(TEXT.performanceAnswer);
const other = text(TEXT.other);

/** RTE 4.2.9.1: the form of `correct_responses.n.pattern` for each type of interaction. */
const CORRECT: Readers = {
  'true-false': trueFalse,
  choice,
  'fill-in': flags([CASE, ORDER], list(localized(TEXT.fillIn), ITEMS.fillIn)),
  'long-fill-in': flags([CASE], localized(TEXT.longFillIn)),
  likert: shortIdentifier,
  matching,
  performance: flags(
    [ORDER],
    list(step(shortIdentifier, rangeOr(answer)), ITEMS.performancePattern),
  ),
  sequencing,
  numeric: range,
  other,
};

/** RTE 4.2.9.2: the form of `learner_response` for each type of interaction. */
const LEARNER: Readers = {
  'true-false': trueFalse,
  choice,
  'fill-in': list(localized(TEXT.fillIn), ITEMS.fillIn),
  'long-fill-in': localized(TEXT.longFillIn),
  likert: shortIdentifier,
  // A learner may have matched nothing. A correct response has at least one pair.
  matching: orEmpty(matching),
  performance: list(step(shortIdentifier, answer), ITEMS.performanceResponse),
  sequencing,
  numeric: real(),
  other,
};

const ONE_PATTERN_ONLY: readonly InteractionType[] = ['true-false', 'likert', 'numeric', 'other'];

export function correctResponseReader(type: InteractionType): Reader {
  return CORRECT[type];
}

export function learnerResponseReader(type: InteractionType): Reader {
  return LEARNER[type];
}

/** True for the types that have one correct response and no more (RTE 4.2.9.1). */
export function hasOnePattern(type: InteractionType): boolean {
  return ONE_PATTERN_ONLY.includes(type);
}

/**
 * True when a pattern repeats one the interaction already has, for the two types the standard
 * forbids it for: a choice set whatever its order, and a sequence in the same order.
 */
export function repeatsPattern(type: InteractionType, pattern: string, others: string[]): boolean {
  if (type === 'choice') {
    return others.some((existing) => sameSet(existing, pattern));
  }
  return type === 'sequencing' && others.includes(pattern);
}
