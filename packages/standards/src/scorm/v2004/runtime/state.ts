import { addDurations, formatDuration } from '../duration.js';
import {
  type Scorm2004AttemptState,
  type Scorm2004Comment,
  type Scorm2004Interaction,
  type Scorm2004Objective,
  type Scorm2004Score,
} from './types.js';

export const NO_NAV_REQUEST = '_none_';

function blankScore(): Scorm2004Score {
  return { scaled: null, raw: null, min: null, max: null };
}

export function newObjective(id: string): Scorm2004Objective {
  return {
    id,
    score: blankScore(),
    successStatus: 'unknown',
    completionStatus: 'unknown',
    progressMeasure: null,
    description: null,
  };
}

export function newInteraction(id: string): Scorm2004Interaction {
  return {
    id,
    type: null,
    objectives: [],
    timestamp: null,
    correctResponses: [],
    weighting: null,
    learnerResponse: null,
    result: null,
    latency: null,
    description: null,
  };
}

export function newComment(): Scorm2004Comment {
  return { comment: null, location: null, timestamp: null };
}

/** The state of a new attempt (the initial values of RTE 4.2). */
export function newAttemptState(objectiveIds: readonly string[] = []): Scorm2004AttemptState {
  return {
    completionStatus: 'unknown',
    successStatus: 'unknown',
    score: blankScore(),
    progressMeasure: null,
    location: null,
    suspendData: null,
    totalTime: formatDuration(0),
    sessionTime: null,
    exit: '',
    terminated: false,
    commentsFromLearner: [],
    objectives: objectiveIds.map(newObjective),
    interactions: [],
    preference: { audioLevel: '1', language: '', deliverySpeed: '1', audioCaptioning: '0' },
    navRequest: NO_NAV_REQUEST,
  };
}

export function copyState(state: Scorm2004AttemptState): Scorm2004AttemptState {
  return {
    ...state,
    score: { ...state.score },
    commentsFromLearner: state.commentsFromLearner.map((comment) => ({ ...comment })),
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
export function withSessionTimeAdded(state: Scorm2004AttemptState): Scorm2004AttemptState {
  const copy = copyState(state);
  if (copy.sessionTime !== null) {
    copy.totalTime = addDurations(copy.totalTime, copy.sessionTime);
    copy.sessionTime = null;
  }
  return copy;
}
