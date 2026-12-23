import { describe, expect, it } from 'vitest';
import { createScorm2004Api } from '../api.js';
import { isScorm2004AttemptState } from '../restore.js';
import { newAttemptState } from '../state.js';
import { type Scorm2004AttemptState } from '../types.js';

const SETTINGS = { learnerId: 'learner-1', learnerName: 'Sam Sample' };

/** A state as a real session stores it, after a trip through JSON. */
function real(): Scorm2004AttemptState {
  const lms = createScorm2004Api({ settings: { ...SETTINGS, objectiveIds: ['main'] } });
  lms.Initialize('');
  lms.SetValue('cmi.location', 'page-4');
  lms.SetValue('cmi.score.scaled', '0.5');
  lms.SetValue('cmi.objectives.0.score.raw', '7');
  lms.SetValue('cmi.comments_from_learner.0.comment', '{lang=en}Clear');
  lms.SetValue('cmi.interactions.0.id', 'question-1');
  lms.SetValue('cmi.interactions.0.type', 'choice');
  lms.SetValue('cmi.interactions.0.objectives.0.id', 'main');
  lms.SetValue('cmi.interactions.0.correct_responses.0.pattern', 'a[,]b');
  lms.SetValue('cmi.interactions.0.learner_response', 'a');
  lms.SetValue('cmi.interactions.0.latency', 'PT5S');
  lms.SetValue('cmi.session_time', 'PT2M');
  lms.SetValue('cmi.exit', 'suspend');
  lms.SetValue('adl.nav.request', '{target=lesson-2}choice');
  lms.Terminate('');
  return JSON.parse(JSON.stringify(lms.snapshot())) as Scorm2004AttemptState;
}

function launch(stored: unknown): () => unknown {
  return () => createScorm2004Api({ settings: SETTINGS, stored: stored as Scorm2004AttemptState });
}

describe('the stored state a launch is given', () => {
  it('accepts what a session stored', () => {
    expect(isScorm2004AttemptState(real())).toBe(true);
    expect(isScorm2004AttemptState(newAttemptState())).toBe(true);
    const lms = createScorm2004Api({ settings: SETTINGS, stored: real() });
    lms.Initialize('');
    expect(lms.GetValue('cmi.entry')).toBe('resume');
    expect(lms.GetValue('cmi.interactions.0.learner_response')).toBe('a');
  });

  it('refuses a list, even one that carries every field', () => {
    expect(isScorm2004AttemptState(Object.assign([], real()))).toBe(false);
    expect(isScorm2004AttemptState({ ...real(), score: Object.assign([], real().score) })).toBe(
      false,
    );
  });

  it('launches a first attempt when nothing is stored', () => {
    expect(launch(null)).not.toThrow();
    expect(launch(undefined)).not.toThrow();
  });

  it.each([
    ['is not an object', () => 'state'],
    ['is an array', () => []],
    ['is empty', () => ({})],
    ['has no objectives', () => ({ ...real(), objectives: undefined })],
    ['has an objective that is not a record', () => ({ ...real(), objectives: [null] })],
    [
      'has an objective with no id',
      () => ({ ...real(), objectives: [{ ...real().objectives[0], id: '' }] }),
    ],
    [
      'has more objectives than the LMS keeps',
      () => ({ ...real(), objectives: Array.from({ length: 401 }, () => real().objectives[0]) }),
    ],
    ['has a total time that is not a duration', () => ({ ...real(), totalTime: 'garbage' })],
    ['has a session time that is not a duration', () => ({ ...real(), sessionTime: '00:05:00' })],
    ['has a status outside the vocabulary', () => ({ ...real(), completionStatus: 'bogus' })],
    ['has a success status outside the vocabulary', () => ({ ...real(), successStatus: 'won' })],
    ['has a location that is not text', () => ({ ...real(), location: 42 })],
    [
      'has a scaled score out of range',
      () => ({ ...real(), score: { ...real().score, scaled: '5' } }),
    ],
    [
      'has a raw score that is not a number',
      () => ({ ...real(), score: { ...real().score, raw: 'ten' } }),
    ],
    ['has no score', () => ({ ...real(), score: null })],
    ['has a progress measure out of range', () => ({ ...real(), progressMeasure: '2' })],
    ['has an exit outside the vocabulary', () => ({ ...real(), exit: 'bye' })],
    ['has a terminated flag that is not a boolean', () => ({ ...real(), terminated: 'yes' })],
    [
      'has a comment that is not text',
      () => ({ ...real(), commentsFromLearner: [{ comment: 3, location: null, timestamp: null }] }),
    ],
    [
      'has an interaction of an unknown type',
      () => ({ ...real(), interactions: [{ ...real().interactions[0], type: 'essay' }] }),
    ],
    [
      'has an interaction whose objectives are not a list',
      () => ({ ...real(), interactions: [{ ...real().interactions[0], objectives: 'main' }] }),
    ],
    [
      'has an interaction with a pattern that is not text',
      () => ({ ...real(), interactions: [{ ...real().interactions[0], correctResponses: [1] }] }),
    ],
    ['has no learner preference', () => ({ ...real(), preference: undefined })],
    [
      'has a preference outside its vocabulary',
      () => ({ ...real(), preference: { ...real().preference, audioCaptioning: '2' } }),
    ],
    ['has a navigation request outside the vocabulary', () => ({ ...real(), navRequest: 'next' })],
  ])('refuses a state that %s', (_why, make) => {
    const stored = make();
    expect(isScorm2004AttemptState(stored)).toBe(false);
    expect(launch(stored)).toThrow(RangeError);
    expect(launch(stored)).toThrow(/stored state/);
  });

  it('names the part of the state that is wrong', () => {
    expect(launch({ ...real(), totalTime: 'garbage' })).toThrow(/totalTime/);
    expect(launch({ ...real(), objectives: [null] })).toThrow(/objectives/);
  });
});
