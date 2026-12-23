import { scorm } from '@open-lms/standards';
import { type LaunchSettings } from '../package/manifest.js';
import { type Learner, type Outcome, type Runtime, type SetCall } from './types.js';

type State = scorm.Scorm2004AttemptState;

const NOBODY: Learner = { id: '', name: '' };

export function scorm2004Settings(
  settings: LaunchSettings,
  learner: Learner,
): scorm.Scorm2004LaunchSettings {
  if (settings.scormVersion !== '2004') {
    throw new Error('a SCORM 2004 session needs a SCORM 2004 package');
  }
  const { scormVersion: _version, ...item } = settings;
  return { ...item, learnerId: learner.id, learnerName: learner.name };
}

// The library times a session from the moment it is opened. Here it is opened again for every
// request, so its first reading of the clock is the real start and any later one is now.
function clockOf(elapsedSeconds: number): () => number {
  let started = false;
  return () => {
    const reading = started ? elapsedSeconds * 1000 : 0;
    started = true;
    return reading;
  };
}

function shareOf(progressMeasure: string | null): number | null {
  const share = progressMeasure === null ? NaN : Number(progressMeasure);
  return Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : null;
}

/** The state without the statuses that were only given back. */
function ownWords(state: State, given: State | null): State {
  if (given === null) {
    return state;
  }
  return {
    ...state,
    completionStatus: given.completionStatus === 'unknown' ? state.completionStatus : 'unknown',
    successStatus: given.successStatus === 'unknown' ? state.successStatus : 'unknown',
    progressMeasure: given.progressMeasure === null ? state.progressMeasure : null,
  };
}

export const scorm2004: Runtime<State> = {
  open({ settings, learner, stored, elapsedSeconds }) {
    const api = scorm.createScorm2004Api({
      settings: scorm2004Settings(settings, learner),
      stored,
      now: clockOf(elapsedSeconds),
    });
    api.Initialize('');
    return {
      set: ({ element, value }) => api.SetValue(element, value) === 'true',
      end: (how) => {
        const ended = how === 'finish' ? api.Terminate('') : api.Commit('');
        return ended === 'true' ? api.snapshot() : undefined;
      },
    };
  },
  reopen(live) {
    const calls: SetCall[] = [];
    if (live.sessionTime !== null) {
      calls.push({ element: 'cmi.session_time', value: live.sessionTime });
    }
    if (live.exit !== '') {
      calls.push({ element: 'cmi.exit', value: live.exit });
    }
    if (live.navRequest !== '_none_') {
      calls.push({ element: 'adl.nav.request', value: live.navRequest });
    }
    return { stored: { ...live, sessionTime: null }, calls };
  },
  outcome(state, launchSettings, { finished, elapsedSeconds, given }): Outcome {
    const settings = scorm2004Settings(launchSettings, NOBODY);
    const counted = finished ? state : scorm.finishScorm2004Attempt(state);
    const result = scorm.summariseScorm2004Attempt(counted, settings);
    const said = ownWords(counted, given);
    const own = scorm.summariseScorm2004Attempt(said, settings);
    return {
      completed: result.completed,
      success: own.success,
      // A verdict the LMS works out from the score alone is there from the first answer on.
      settled: own.completed || said.successStatus !== 'unknown',
      scoreRaw: result.scoreRaw,
      scoreScaled: result.scoreScaled,
      progress: shareOf(state.progressMeasure),
      totalTimeSeconds: result.totalTimeSeconds,
      // The library measures such a session only when it ends, and this one may never do that.
      unreportedSeconds: finished || state.sessionTime !== null ? 0 : elapsedSeconds,
    };
  },
  stillGiven: (given, set) => ({
    ...given,
    completionStatus: set.has('cmi.completion_status') ? 'unknown' : given.completionStatus,
    successStatus: set.has('cmi.success_status') ? 'unknown' : given.successStatus,
    progressMeasure: set.has('cmi.progress_measure') ? null : given.progressMeasure,
  }),
  carriesOn: (state) => !scorm.scorm2004AttemptEnded(state),
};
