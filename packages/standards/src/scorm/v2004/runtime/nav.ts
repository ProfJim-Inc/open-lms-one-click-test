import { type Context, type ElementEntry, type ElementSpec, mismatch } from './element.js';
import { ERROR, done } from './errors.js';
import { parseNavRequest } from './nav-request.js';
import { gap, pastTheEnd } from './records.js';

const UNKNOWN = 'unknown';

/** `adl.nav.request_valid` answers true, false or unknown (REQ_48 to REQ_50, REQ_119). */
function validity(known: boolean | undefined): string {
  return known === undefined ? UNKNOWN : String(known);
}

/**
 * The SCO leaves a navigation request here for the LMS to read when the session ends. This
 * library keeps it and hands it over with each commit. It does not act on it.
 */
const REQUEST: ElementSpec = {
  get: (context) => done(context.state.navRequest),
  set: (context, _indexes, value) => {
    if (parseNavRequest(value) === undefined) {
      return mismatch(ERROR.typeMismatch);
    }
    context.state.navRequest = value;
    return done('');
  },
};

/** There are no shared data stores, so every index is past the end. */
const NO_STORE_ID: ElementSpec = { get: pastTheEnd };
const NO_STORE: ElementSpec = { get: pastTheEnd, set: gap };

export const ADL_ELEMENTS: readonly ElementEntry[] = [
  ['adl.nav.request', REQUEST],
  [
    'adl.nav.request_valid.continue',
    { get: (context) => done(validity(context.settings.navigation.continue)) },
  ],
  [
    'adl.nav.request_valid.previous',
    { get: (context) => done(validity(context.settings.navigation.previous)) },
  ],
  ['adl.data.0.id', NO_STORE_ID],
  ['adl.data.0.store', NO_STORE],
];

// The target is an item identifier, which may hold dots, so these names are matched whole.
const TARGET_VALID = /^adl\.nav\.request_valid\.(?:choice|jump)\.\{target=(.+)\}$/s;

/**
 * The answer to `adl.nav.request_valid.choice.{target=...}` or `.jump.{target=...}`, or
 * undefined when the name is not one of those. Nothing of sequencing is enforced, so a jump is
 * possible exactly where a choice is.
 */
export function targetValidity(context: Context, element: string): string | undefined {
  const target = TARGET_VALID.exec(element)?.[1];
  if (target === undefined) {
    return undefined;
  }
  const { targets } = context.settings.navigation;
  return validity(targets?.includes(target));
}
