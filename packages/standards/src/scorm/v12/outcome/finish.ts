import { type ResolvedSettings, resolveSettings } from '../runtime/settings.js';
import { withSessionTimeAdded } from '../runtime/state.js';
import { type Scorm12AttemptState, type Scorm12LaunchSettings } from '../runtime/types.js';
import { type EntryValue, type LessonStatus } from '../vocabulary.js';

/**
 * `cmi.core.entry` for a launch (RTE 3.4.4): `ab-initio` the first time, `resume` when the
 * last session exited with `suspend`, otherwise an empty string.
 */
export function scorm12Entry(stored: Scorm12AttemptState | null | undefined): EntryValue {
  if (stored === null || stored === undefined) {
    return 'ab-initio';
  }
  return stored.exit === 'suspend' ? 'resume' : '';
}

/** Browse mode is the one case where the specification names `browsed` as the LMS's choice. */
function statusWhenNeverSet(settings: ResolvedSettings): LessonStatus {
  return settings.mode === 'browse' ? 'browsed' : 'completed';
}

function finalStatus(state: Scorm12AttemptState, settings: ResolvedSettings): LessonStatus {
  const status =
    state.lessonStatus === 'not attempted' ? statusWhenNeverSet(settings) : state.lessonStatus;
  const graded = settings.mode === 'normal' && settings.credit === 'credit';
  if (!graded || settings.masteryScore === null || state.score.raw === '') {
    return status;
  }
  return Number(state.score.raw) >= settings.masteryScore ? 'passed' : 'failed';
}

export function finishWith(
  state: Scorm12AttemptState,
  settings: ResolvedSettings,
): Scorm12AttemptState {
  const finished = withSessionTimeAdded(state);
  finished.lessonStatus = finalStatus(finished, settings);
  return finished;
}

/**
 * What the LMS does to the state on LMSFinish (RTE 3.4.4, cmi.core.total_time and
 * cmi.core.lesson_status). Returns a new state. Applying it twice changes nothing more.
 */
export function finishScorm12Attempt(
  state: Scorm12AttemptState,
  settings: Scorm12LaunchSettings,
): Scorm12AttemptState {
  return finishWith(state, resolveSettings(settings));
}
