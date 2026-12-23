import { describe, expect, it, vi } from 'vitest';
import { SCORM2004_MAX_STATE_LENGTH } from '../../../index.js';
import { createScorm2004Api } from '../api.js';
import { isScorm2004AttemptState } from '../restore.js';
import { newAttemptState, newInteraction, newObjective } from '../state.js';
import { stateLength } from '../state-limit.js';
import { type Scorm2004Api, type Scorm2004AttemptState, type Scorm2004Comment } from '../types.js';

const SETTINGS = { learnerId: 'learner-1', learnerName: 'Sam Sample' };
const MAX = SCORM2004_MAX_STATE_LENGTH;
const LOCATION = 'cmi.location';
const SUSPEND_DATA = 'cmi.suspend_data';

// The records of a big state share their text, so a test holds little of it in memory.
const CHUNK = 125_000;
const comments = (count: number, comment: string): Scorm2004Comment[] =>
  Array.from({ length: count }, () => ({ comment, location: null, timestamp: null }));

/** A suspended attempt with room for `room` more characters. */
function almostFull(room: number): Scorm2004AttemptState {
  const state = newAttemptState();
  state.exit = 'suspend';
  state.commentsFromLearner = comments(MAX / CHUNK - 1, 'x'.repeat(CHUNK));
  state.suspendData = 'x'.repeat(MAX - stateLength(state) - room);
  return state;
}

function launch(stored?: Scorm2004AttemptState): Scorm2004Api {
  const lms = createScorm2004Api({ settings: SETTINGS, stored, now: () => 0 });
  lms.Initialize('');
  return lms;
}

const set = (lms: Scorm2004Api, element: string, value: string): string[] => [
  lms.SetValue(element, value),
  lms.GetLastError(),
];
const OK = ['true', '0'];
const FULL = ['false', '351'];

describe('the length of a stored state', () => {
  it('is the characters of its values, as an SPM counts them (RTE 4.1.1.7)', () => {
    const state = newAttemptState();
    const blank = stateLength(state);
    state.location = 'page-4';
    state.suspendData = '\u{1F600}\u{1F600}';
    state.interactions = [{ ...newInteraction('q1'), correctResponses: ['a', 'bc'] }];
    expect(stateLength(state) - blank).toBe(6 + 2 + 2 + 3);
  });

  it('leaves out what the LMS changes when a session ends or starts', () => {
    const state = newAttemptState();
    const later = { ...state, totalTime: 'PT100H', sessionTime: 'PT1M', exit: 'suspend' as const };
    expect(stateLength({ ...later, navRequest: 'suspendAll' })).toBe(stateLength(state));
  });
});

describe('the limit on a whole attempt', () => {
  const id = (n: number): string => `${n}`.padEnd(4000, 'i');
  const localized = (length: number): string =>
    `{lang=${'en'.padEnd(250, '-abcdefg')}}${'x'.repeat(length)}`;
  const steps = (count: number): string =>
    Array.from({ length: count }, () => `${'s'.repeat(250)}[.]${'a'.repeat(250)}`).join('[,]');
  const WHEN = '2030-12-31T23:59:59.99+12:00';
  const NUMBER = '0.'.padEnd(50, '1');
  const PATTERN = `{order_matters=false}${steps(125)}`;
  const RESPONSE = steps(250);

  /** Every element and every collection at the smallest permitted maximum, all at once. */
  function guaranteed(): Scorm2004AttemptState {
    const score = { scaled: NUMBER, raw: NUMBER, min: NUMBER, max: NUMBER };
    return {
      ...newAttemptState(),
      score,
      progressMeasure: NUMBER,
      exit: 'suspend',
      // RTE 4.2.14: 1000 characters. RTE 4.2.23: 64000.
      location: 'l'.repeat(1000),
      suspendData: 's'.repeat(64_000),
      // RTE 4.2.2: 250 comments, each of 4000 characters with a location of 250.
      commentsFromLearner: Array.from({ length: 250 }, () => ({
        comment: localized(4000),
        location: 'l'.repeat(250),
        timestamp: WHEN,
      })),
      // RTE 4.2.17: 100 objectives, with an id of 4000 characters and a description of 250.
      objectives: Array.from({ length: 100 }, (_unused, n) => ({
        ...newObjective(id(n)),
        score,
        completionStatus: 'not attempted' as const,
        progressMeasure: NUMBER,
        description: localized(250),
      })),
      // RTE 4.2.9: 250 interactions with 10 objective ids each. RTE 4.2.9.1 and 4.2.9.2: the
      // longest type is performance, with 5 patterns of 125 steps and a response of 250 steps.
      interactions: Array.from({ length: 250 }, (_unused, n) => ({
        ...newInteraction(id(n)),
        type: 'performance',
        objectives: Array.from({ length: 10 }, (_none, m) => id(m)),
        timestamp: WHEN,
        correctResponses: Array.from({ length: 5 }, () => PATTERN),
        weighting: NUMBER,
        learnerResponse: RESPONSE,
        result: NUMBER,
        latency: 'PT1H30M5.25S',
        description: localized(250),
      })),
      preference: {
        audioLevel: NUMBER,
        language: 'en'.padEnd(250, '-abcdefg'),
        deliverySpeed: NUMBER,
        audioCaptioning: '-1',
      },
    };
  }

  it('leaves room for every size the standard guarantees, all at once (RTE 4.1.1.7)', () => {
    const state = guaranteed();
    expect(stateLength(state)).toBeLessThan(MAX);
    expect(isScorm2004AttemptState(state)).toBe(true);
    const lms = launch(state);
    expect(set(lms, SUSPEND_DATA, 't'.repeat(64_000))).toEqual(OK);
    expect(lms.Terminate('')).toBe('true');
  });

  it('counts a guaranteed response that is kept whole', () => {
    const lms = launch();
    lms.SetValue('cmi.interactions.0.id', id(0));
    lms.SetValue('cmi.interactions.0.type', 'performance');
    for (const [element, value] of [
      ['cmi.interactions.0.correct_responses.0.pattern', PATTERN],
      ['cmi.interactions.0.learner_response', RESPONSE],
      ['cmi.interactions.0.description', localized(250)],
    ] as const) {
      expect(set(lms, element, value)).toEqual(OK);
      expect(lms.GetDiagnostic('')).toBe('No Error');
      expect(lms.GetValue(element)).toBe(value);
    }
  });

  it('takes the last character that fits, and refuses the next with 351 (REQ_7.11)', () => {
    const lms = launch(almostFull(6));
    expect(set(lms, LOCATION, 'page-10')).toEqual(FULL);
    expect(lms.GetDiagnostic('')).toContain(LOCATION);
    expect(lms.GetDiagnostic('')).toContain(String(MAX));
    expect(lms.GetValue(LOCATION)).toBe('');
    expect(lms.GetLastError()).toBe('403');
    expect(set(lms, LOCATION, 'page-9')).toEqual(OK);
    expect(set(lms, LOCATION, 'page-10')).toEqual(FULL);
    expect(lms.GetValue(LOCATION)).toBe('page-9');
  });

  it.each([
    ['cmi.interactions', 'cmi.interactions.0.id'],
    ['cmi.objectives', 'cmi.objectives.0.id'],
  ])('leaves %s as it was when a new record does not fit', (collection, element) => {
    const lms = launch(almostFull(3));
    expect(set(lms, element, 'question-1')).toEqual(FULL);
    expect(lms.GetValue(`${collection}._count`)).toBe('0');
    lms.Commit('');
    expect(lms.snapshot()).toMatchObject({ interactions: [], objectives: [] });
  });

  it('refuses a list entry inside an interaction that does not fit', () => {
    const stored = almostFull(0);
    stored.interactions = [{ ...newInteraction('question-1'), type: 'choice' }];
    stored.suspendData = stored.suspendData?.slice(stateLength(stored) - MAX) ?? '';
    expect(stateLength(stored)).toBe(MAX);
    const lms = launch(stored);
    expect(set(lms, 'cmi.interactions.0.correct_responses.0.pattern', 'a')).toEqual(FULL);
    expect(set(lms, 'cmi.interactions.0.objectives.0.id', 'a')).toEqual(FULL);
    expect(set(lms, 'cmi.interactions.0.learner_response', 'a')).toEqual(FULL);
    expect(lms.GetValue('cmi.interactions.0.correct_responses._count')).toBe('0');
    expect(lms.GetValue('cmi.interactions.0.objectives._count')).toBe('0');
  });

  it('counts what is kept of a value, not what is cut', () => {
    const lms = launch(almostFull(1000));
    expect(set(lms, LOCATION, 'x'.repeat(5000))).toEqual(OK);
    expect(lms.GetValue(LOCATION)).toHaveLength(1000);
  });

  // Measuring the whole attempt on every write took seconds over an attempt this long.
  it('does not measure the attempt again for each write that surely fits', () => {
    const lms = launch();
    const measured = vi.spyOn(Object, 'values');
    for (let n = 0; n < 1000; n += 1) {
      expect(set(lms, `cmi.interactions.${n}.id`, `question-${n}`)).toEqual(OK);
    }
    const calls = measured.mock.calls.length;
    measured.mockRestore();
    expect(calls).toBeLessThan(100);
  });

  it('still finds the limit after many writes that were not measured', () => {
    const lms = launch(almostFull(1000));
    for (let n = 0; n < 50; n += 1) {
      expect(set(lms, LOCATION, String(n).padEnd(400, 'x'))).toEqual(OK);
    }
    expect(set(lms, 'cmi.interactions.0.id', 'i'.repeat(601))).toEqual(FULL);
    expect(set(lms, 'cmi.interactions.0.id', 'i'.repeat(600))).toEqual(OK);
    expect(set(lms, 'cmi.interactions.1.id', 'i')).toEqual(FULL);
    expect(lms.GetValue('cmi.interactions._count')).toBe('1');
  });

  it('uses up the room it found, so that many small records do not pass the limit', () => {
    const lms = launch(almostFull(1000));
    // Each record is its id and two statuses of "unknown": 114 characters, so eight fit.
    const answers = Array.from({ length: 12 }, (_unused, n) =>
      lms.SetValue(`cmi.objectives.${n}.id`, String(n).padEnd(100, 'x')),
    );
    expect(answers.filter((answer) => answer === 'true')).toHaveLength(8);
    expect(lms.GetValue('cmi.objectives._count')).toBe('8');
    lms.Commit('');
    expect(stateLength(lms.snapshot())).toBe(MAX - 1000 + 8 * 114);
  });

  it('gives a wrong value its own error first', () => {
    expect(set(launch(almostFull(0)), 'cmi.score.raw', 'ten')).toEqual(['false', '406']);
  });

  it('still takes shorter values in a full attempt, and then has room again', () => {
    const lms = launch(almostFull(0));
    expect(set(lms, LOCATION, 'page-4')).toEqual(FULL);
    expect(set(lms, SUSPEND_DATA, 'short')).toEqual(OK);
    expect(set(lms, LOCATION, 'page-4')).toEqual(OK);
  });

  it('ends a full attempt and opens it again with everything in it', () => {
    let time = 0;
    const stored = { ...almostFull(0), totalTime: 'P9Y' };
    const lms = createScorm2004Api({ settings: SETTINGS, stored, now: () => time });
    lms.Initialize('');
    time = 5000;
    expect(set(lms, 'cmi.exit', 'suspend')).toEqual(OK);
    expect(set(lms, 'adl.nav.request', 'suspendAll')).toEqual(OK);
    expect(lms.Terminate('')).toBe('true');
    const saved = lms.snapshot();
    expect(saved.totalTime).toBe('PT78840H5S');
    expect(isScorm2004AttemptState(saved)).toBe(true);
    expect(launch(saved).GetValue('cmi.entry')).toBe('resume');
  });

  it('counts a character outside the basic plane once', () => {
    const state = almostFull(1);
    expect(isScorm2004AttemptState({ ...state, location: '\u{1F600}' })).toBe(true);
    expect(isScorm2004AttemptState({ ...state, location: '\u{1F600}x' })).toBe(false);
  });

  it('takes a character outside the basic plane as the last one that fits', () => {
    const lms = launch(almostFull(1));
    expect(set(lms, LOCATION, '\u{1F600}\u{1F600}')).toEqual(FULL);
    expect(set(lms, LOCATION, '\u{1F600}')).toEqual(OK);
  });

  it('refuses a stored state over the limit at launch, and takes one at the limit', () => {
    expect(isScorm2004AttemptState(almostFull(0))).toBe(true);
    const over = almostFull(-1);
    expect(isScorm2004AttemptState(over)).toBe(false);
    expect(() => launch(over)).toThrow(RangeError);
    expect(() => launch(over)).toThrow(new RegExp(`stored state.*${MAX}`));
  });

  it('counts text a stored state has no business holding', () => {
    const padded = { ...newAttemptState(), extra: [comments(1001, 'x'.repeat(CHUNK))] };
    expect(isScorm2004AttemptState(padded)).toBe(false);
  });

  // Stored JSON has no cycles. A host that keeps states in memory could make one.
  it.each([
    ['itself', (state: object) => state],
    [
      'a list that holds itself',
      () => {
        const list: unknown[] = [];
        list.push(list);
        return list;
      },
    ],
    [
      'a wide list that holds itself',
      () => {
        const list: unknown[] = [];
        list.push(...Array.from({ length: 1000 }, () => list));
        return list;
      },
    ],
  ])(
    'refuses a state that holds %s, and does not hang',
    (_what, make) => {
      const cyclic: Scorm2004AttemptState & { extra?: unknown } = newAttemptState();
      cyclic.extra = make(cyclic);
      expect(isScorm2004AttemptState(cyclic)).toBe(false);
      expect(() => launch(cyclic)).toThrow(/stored state/);
    },
    30_000,
  );

  it('takes a state with every record the LMS keeps', () => {
    const state = newAttemptState();
    const some = (count: number): string[] =>
      Array.from({ length: count }, (_unused, n) => `i${n}`);
    state.commentsFromLearner = comments(1000, 'x');
    state.objectives = some(400).map(newObjective);
    state.interactions = some(1000).map((name) => ({
      ...newInteraction(name),
      objectives: some(40),
      correctResponses: some(40),
    }));
    expect(isScorm2004AttemptState(state)).toBe(true);
  });
});
