import { scorm } from '@open-lms/standards';
import { type LaunchSettings } from '../package/manifest.js';
import { type Learner, type Outcome, type Runtime, type SetCall } from './types.js';

type State = scorm.Scorm12AttemptState;

const NOBODY: Learner = { id: '', name: '' };

export function scorm12Settings(
  settings: LaunchSettings,
  learner: Learner,
): scorm.Scorm12LaunchSettings {
  if (settings.scormVersion !== '1.2') {
    throw new Error('a SCORM 1.2 session needs a SCORM 1.2 package');
  }
  const { scormVersion: _version, ...item } = settings;
  return { ...item, learnerId: learner.id, learnerName: learner.name };
}

const STATUS = 'cmi.core.lesson_status';
const DONE: readonly string[] = ['passed', 'completed', 'failed'];

const saysDone = (state: State | null): boolean =>
  state !== null && DONE.includes(state.lessonStatus);

// Mastery is only applied when the session ends, so a commit is judged as if it ended there:
// "completed" with a score below mastery is a fail, not a pass. Until the content itself says it
// is done its status is left alone, or a first good answer would complete the course.
function judged(state: State, settings: scorm.Scorm12LaunchSettings): State {
  const { lessonStatus } = state;
  const finished = scorm.finishScorm12Attempt(state, settings);
  return saysDone(state) ? finished : { ...finished, lessonStatus };
}

export const scorm12: Runtime<State> = {
  open({ settings, learner, stored }) {
    const api = scorm.createScorm12Api({ settings: scorm12Settings(settings, learner), stored });
    api.LMSInitialize('');
    return {
      set: ({ element, value }) => api.LMSSetValue(element, value) === 'true',
      end: (how) => {
        const ended = how === 'finish' ? api.LMSFinish('') : api.LMSCommit('');
        return ended === 'true' ? api.snapshot() : undefined;
      },
    };
  },
  reopen(live) {
    const calls: SetCall[] = [];
    if (live.sessionTime !== '') {
      calls.push({ element: 'cmi.core.session_time', value: live.sessionTime });
    }
    if (live.exit !== '') {
      calls.push({ element: 'cmi.core.exit', value: live.exit });
    }
    return { stored: { ...live, sessionTime: '' }, calls };
  },
  outcome(state, launchSettings, { finished, open, given }): Outcome {
    const settings = scorm12Settings(launchSettings, NOBODY);
    const counted = finished ? state : judged(state, settings);
    const result = scorm.summariseScorm12Attempt(counted, settings);
    const ownStatus = !saysDone(given);
    return {
      completed: result.completed,
      success: ownStatus ? result.success : 'unknown',
      settled: ownStatus && saysDone(open),
      scoreRaw: result.scoreRaw,
      scoreScaled: result.scoreScaled,
      progress: null,
      totalTimeSeconds: result.totalTimeSeconds,
      // SCORM 1.2 leaves time to the content: what it does not report is not counted.
      unreportedSeconds: 0,
    };
  },
  stillGiven: (given, set) =>
    set.has(STATUS) ? { ...given, lessonStatus: 'not attempted' } : given,
  // SCORM 1.2 has no end of an attempt: the content gets its data back at every launch.
  carriesOn: () => true,
};
