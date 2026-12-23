import { formatDuration } from '../duration.js';
import { copyState, withSessionTimeAdded } from '../runtime/state.js';
import { type Scorm2004AttemptState } from '../runtime/types.js';

export interface FinishOptions {
  /**
   * How long the session lasted by the LMS's own clock. Used only when the SCO never set
   * `cmi.session_time` (REQ_76.3).
   */
  measuredSessionSeconds?: number | null;
}

/**
 * What the LMS does to the state on Terminate (RTE 4.2.21 and 4.2.25): the session time is
 * added to the total time once, and the state is marked as terminated. Returns a new state.
 * Applying it to a terminated state changes nothing more.
 */
export function finishScorm2004Attempt(
  state: Scorm2004AttemptState,
  options: FinishOptions = {},
): Scorm2004AttemptState {
  if (state.terminated) {
    return copyState(state);
  }
  const measured = options.measuredSessionSeconds ?? null;
  const sessionTime = state.sessionTime ?? (measured === null ? null : formatDuration(measured));
  return { ...withSessionTimeAdded({ ...state, sessionTime }), terminated: true };
}
