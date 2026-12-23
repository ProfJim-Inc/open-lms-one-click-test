import { COUNTS } from './collections.js';
import { type Indexes } from './element.js';
import { type Scorm12AttemptState } from './types.js';

interface Limit {
  collection: string;
  /** Which of the indexes in an element name picks the record. */
  depth: number;
  most: number;
}

// SCORM 1.2 does not say how many records an LMS must keep. These are the numbers this library
// keeps for SCORM 2004, four times what that standard asks for. Without a limit, content could
// make the stored state grow without end.
const LIMITS: readonly Limit[] = [
  { collection: 'cmi.objectives', depth: 0, most: 400 },
  { collection: 'cmi.interactions', depth: 0, most: 1000 },
  { collection: 'cmi.interactions.0.objectives', depth: 1, most: 40 },
  { collection: 'cmi.interactions.0.correct_responses', depth: 1, most: 40 },
];

/** The limit that stops a write, when it would add a record to a collection that is full. */
export function limitReached(
  state: Scorm12AttemptState,
  pattern: string,
  indexes: Indexes,
): number | undefined {
  return LIMITS.find(({ collection, depth, most }) => {
    const count = COUNTS.get(collection)?.(state, indexes) ?? 0;
    return pattern.startsWith(`${collection}.0.`) && indexes[depth] === count && count >= most;
  })?.most;
}
