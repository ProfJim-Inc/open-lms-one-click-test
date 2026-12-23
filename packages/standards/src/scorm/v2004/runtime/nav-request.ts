import { isOneOf, NAV_REQUESTS } from '../vocabulary.js';
import { TEXT } from './limits.js';
import { isLongerThan } from './values.js';
import { type Scorm2004NavRequest } from './types.js';

// `{target=<item identifier>}choice` and `{target=<item identifier>}jump` (REQ_47.2).
const TARGETED = /^\{target=(.+)\}(choice|jump)$/s;
const NEEDS_TARGET: readonly string[] = ['choice', 'jump'];
const WRAPPER_LENGTH = '{target=}choice'.length;
const NOTHING: Scorm2004NavRequest = { request: '_none_', target: null };
const EXIT_ALL: Scorm2004NavRequest = { request: 'exitAll', target: null };

/** Reads a value of `adl.nav.request`. Undefined when it is not in the vocabulary. */
export function parseNavRequest(value: string): Scorm2004NavRequest | undefined {
  // A character takes at most two code units, so this bounds the work before the pattern runs.
  if (value.length > 2 * TEXT.longIdentifier + WRAPPER_LENGTH) {
    return undefined;
  }
  const targeted = TARGETED.exec(value);
  const target = targeted?.[1] ?? '';
  if (targeted !== null) {
    return isLongerThan(target, TEXT.longIdentifier)
      ? undefined
      : { request: targeted[2] === 'jump' ? 'jump' : 'choice', target };
  }
  return isOneOf(NAV_REQUESTS, value) && !NEEDS_TARGET.includes(value)
    ? { request: value, target: null }
    : undefined;
}

/**
 * The navigation request the LMS is to process when the SCO is taken away, given what the SCO
 * asked for and how it exited. After `suspend` the request is not processed, except a suspend
 * of everything (REQ_47.5). After `time-out` or `logout` the LMS exits everything instead
 * (REQ_63.4.1, REQ_63.4.3).
 */
export function navRequestToProcess(state: {
  exit: string;
  navRequest: string;
}): Scorm2004NavRequest {
  if (state.exit === 'time-out' || state.exit === 'logout') {
    return EXIT_ALL;
  }
  const asked = parseNavRequest(state.navRequest) ?? NOTHING;
  return state.exit === 'suspend' && asked.request !== 'suspendAll' ? NOTHING : { ...asked };
}
