import { navRequestToProcess } from '../runtime/nav-request.js';
import { newAttemptState, NO_NAV_REQUEST, withSessionTimeAdded } from '../runtime/state.js';
import { type Scorm2004AttemptState } from '../runtime/types.js';
import { type Entry } from '../vocabulary.js';

type Stored = Scorm2004AttemptState | null | undefined;

/**
 * True when the SCO asked for its attempt to be suspended: `cmi.exit` is `suspend`, or the
 * request the LMS processes is Suspend All, which suspends whatever `cmi.exit` says (RTE 4.2.7,
 * the ADL note of 4.2.8). After `time-out` or `logout` the LMS exits everything instead.
 */
export function scorm2004Suspended(stored: Scorm2004AttemptState): boolean {
  return stored.exit === 'suspend' || navRequestToProcess(stored).request === 'suspendAll';
}

/**
 * True when the attempt is over and the next launch starts a new one with new data: the SCO
 * called Terminate and did not ask to be suspended (RTE 4.2.8).
 *
 * A session that never reached Terminate does not end the attempt. The standard does not say
 * what an LMS does then; keeping the data is the choice that loses nothing.
 */
export function scorm2004AttemptEnded(stored: Scorm2004AttemptState): boolean {
  return stored.terminated && !scorm2004Suspended(stored);
}

/**
 * `cmi.entry` for a launch (RTE 4.2.7, REQ_62.3): `ab-initio` for a new attempt, `resume` when
 * the last session was suspended, otherwise an empty string.
 */
export function scorm2004Entry(stored: Stored): Entry {
  if (stored === null || stored === undefined || scorm2004AttemptEnded(stored)) {
    return 'ab-initio';
  }
  return scorm2004Suspended(stored) ? 'resume' : '';
}

/**
 * The state a session starts from. A new attempt starts empty, with one objective for each id
 * the manifest declares (REQ_72.3.3.1). A continued attempt keeps its data; `exit`,
 * `adl.nav.request` and the pending session time belong to the session that set them.
 */
export function scorm2004OpeningState(
  stored: Stored,
  objectiveIds: readonly string[] = [],
): Scorm2004AttemptState {
  if (stored === null || stored === undefined || scorm2004AttemptEnded(stored)) {
    return newAttemptState(objectiveIds);
  }
  return {
    ...withSessionTimeAdded(stored),
    exit: '',
    terminated: false,
    navRequest: NO_NAV_REQUEST,
  };
}
