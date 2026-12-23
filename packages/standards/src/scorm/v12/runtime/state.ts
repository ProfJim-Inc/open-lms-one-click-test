import { addTimespans, formatTimespan } from '../timespan.js';
import {
  type Scorm12AttemptState,
  type Scorm12Interaction,
  type Scorm12Objective,
  type Scorm12Score,
} from './types.js';

function blankScore(): Scorm12Score {
  return { raw: '', min: '', max: '' };
}

export function newObjective(): Scorm12Objective {
  return { id: '', score: blankScore(), status: '' };
}

export function newInteraction(): Scorm12Interaction {
  return {
    id: '',
    objectives: [],
    time: '',
    type: '',
    correctResponses: [],
    weighting: '',
    studentResponse: '',
    result: '',
    latency: '',
  };
}

/** The state of an attempt nobody has launched yet (RTE 3.4.4 initial values). */
export function newAttemptState(): Scorm12AttemptState {
  return {
    lessonLocation: '',
    lessonStatus: 'not attempted',
    score: blankScore(),
    totalTime: formatTimespan(0),
    sessionTime: '',
    exit: '',
    suspendData: '',
    comments: '',
    objectives: [],
    interactions: [],
    preference: { audio: '0', language: '', speed: '0', text: '0' },
  };
}

export function copyState(state: Scorm12AttemptState): Scorm12AttemptState {
  return {
    ...state,
    score: { ...state.score },
    objectives: state.objectives.map((objective) => ({
      ...objective,
      score: { ...objective.score },
    })),
    interactions: state.interactions.map((interaction) => ({
      ...interaction,
      objectives: [...interaction.objectives],
      correctResponses: [...interaction.correctResponses],
    })),
    preference: { ...state.preference },
  };
}

/** A copy with the pending session time moved into the total, so it cannot be counted twice. */
export function withSessionTimeAdded(state: Scorm12AttemptState): Scorm12AttemptState {
  const copy = copyState(state);
  if (copy.sessionTime !== '') {
    copy.totalTime = addTimespans(copy.totalTime, copy.sessionTime);
    copy.sessionTime = '';
  }
  return copy;
}

/**
 * The state a new session starts from. A session that ended without LMSFinish leaves its
 * session time pending, so it is added here. `exit` belongs to the session that set it.
 */
export function openingState(stored: Scorm12AttemptState | null | undefined): Scorm12AttemptState {
  if (stored === null || stored === undefined) {
    return newAttemptState();
  }
  return { ...withSessionTimeAdded(stored), exit: '' };
}
