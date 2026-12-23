import { describe, expect, it } from 'vitest';
import { summariseScorm12Attempt } from '../../../v12/outcome/summary.js';
import { newAttemptState } from '../../runtime/state.js';
import { type Scorm2004AttemptState } from '../../runtime/types.js';
import { scorm2004AttemptEnded, scorm2004Entry, scorm2004OpeningState } from '../attempt.js';
import { finishScorm2004Attempt } from '../finish.js';
import { scorm2004CompletionStatus, scorm2004SuccessStatus } from '../status.js';
import { summariseScorm2004Attempt } from '../summary.js';

const LEARNER = { learnerId: 'learner-1', learnerName: 'Sam Sample' };

function state(changes: Partial<Scorm2004AttemptState> = {}): Scorm2004AttemptState {
  return { ...newAttemptState(), ...changes };
}

function scored(scaled: string | null): Scorm2004AttemptState['score'] {
  return { scaled, raw: null, min: null, max: null };
}

describe('scorm2004CompletionStatus (RTE 4.2.4, table 4.2.4.1a; REQ_59.5.1 to 59.5.4)', () => {
  it.each([
    // threshold, progress measure, set by the SCO, reported
    [0.8, '0.8', 'unknown', 'completed'],
    [0.8, '0.9', 'incomplete', 'completed'],
    [0.8, '1', 'not attempted', 'completed'],
    [0.8, '0.79', 'completed', 'incomplete'],
    [0.8, '0', 'unknown', 'incomplete'],
    [0.8, null, 'completed', 'unknown'],
    [0.8, null, 'incomplete', 'unknown'],
    [0.8, null, 'unknown', 'unknown'],
    [0, '0', 'unknown', 'completed'],
    [1, '0.9999999', 'completed', 'incomplete'],
    [null, '0.1', 'completed', 'completed'],
    [null, '1', 'incomplete', 'incomplete'],
    [null, null, 'not attempted', 'not attempted'],
    [null, null, 'unknown', 'unknown'],
  ] as const)(
    'threshold %s, progress %s, SCO says "%s": reports "%s"',
    (completionThreshold, progressMeasure, completionStatus, reported) => {
      const attempt = state({ progressMeasure, completionStatus });
      expect(scorm2004CompletionStatus(attempt, { completionThreshold })).toBe(reported);
    },
  );

  it('treats a rule that is left out like one that is null', () => {
    expect(scorm2004CompletionStatus(state({ completionStatus: 'completed' }), {})).toBe(
      'completed',
    );
  });
});

describe('scorm2004SuccessStatus (RTE 4.2.22, table 4.2.22.1a; REQ_77.5.1 to 77.5.4)', () => {
  it.each([
    // passing score, scaled score, set by the SCO, reported
    [0.6, '0.6', 'unknown', 'passed'],
    [0.6, '1', 'failed', 'passed'],
    [0.6, '0.59', 'passed', 'failed'],
    [0.6, '-1', 'unknown', 'failed'],
    [0.6, null, 'passed', 'unknown'],
    [0.6, null, 'failed', 'unknown'],
    [-0.5, '-0.5', 'unknown', 'passed'],
    [-0.5, '-0.6', 'passed', 'failed'],
    [1, '0.9999999', 'passed', 'failed'],
    [null, '0.1', 'passed', 'passed'],
    [null, '1', 'failed', 'failed'],
    [null, null, 'unknown', 'unknown'],
  ] as const)(
    'passing score %s, scaled score %s, SCO says "%s": reports "%s"',
    (scaledPassingScore, scaled, successStatus, reported) => {
      const attempt = state({ score: scored(scaled), successStatus });
      expect(scorm2004SuccessStatus(attempt, { scaledPassingScore })).toBe(reported);
    },
  );
});

describe('scorm2004Entry and scorm2004AttemptEnded (RTE 4.2.7 and 4.2.8, REQ_62.3)', () => {
  it('is ab-initio when nothing is stored', () => {
    expect(scorm2004Entry(null)).toBe('ab-initio');
    expect(scorm2004Entry(undefined)).toBe('ab-initio');
  });

  it.each([
    // exit, terminated, attempt ended, entry of the next launch
    ['suspend', true, false, 'resume'],
    ['suspend', false, false, 'resume'],
    ['normal', true, true, 'ab-initio'],
    ['time-out', true, true, 'ab-initio'],
    ['logout', true, true, 'ab-initio'],
    ['', true, true, 'ab-initio'],
    ['normal', false, false, ''],
    ['', false, false, ''],
  ] as const)(
    'exit "%s", terminated %s: ended %s, next entry "%s"',
    (exit, terminated, ended, entry) => {
      const stored = state({ exit, terminated });
      expect(scorm2004AttemptEnded(stored)).toBe(ended);
      expect(scorm2004Entry(stored)).toBe(entry);
    },
  );

  // RTE 4.2.7 and the ADL note of 4.2.8: a Suspend All suspends the attempt whatever cmi.exit
  // says, except that time-out and logout exit everything instead (REQ_63.4.1, REQ_63.4.3).
  it.each([
    // exit, adl.nav.request, attempt ended, entry of the next launch
    ['', 'suspendAll', false, 'resume'],
    ['normal', 'suspendAll', false, 'resume'],
    ['suspend', 'suspendAll', false, 'resume'],
    ['suspend', 'exitAll', false, 'resume'],
    ['time-out', 'suspendAll', true, 'ab-initio'],
    ['logout', 'suspendAll', true, 'ab-initio'],
    ['', 'exitAll', true, 'ab-initio'],
    ['', '{target=lesson-2}choice', true, 'ab-initio'],
  ] as const)(
    'exit "%s" with request %s after Terminate: ended %s, next entry "%s"',
    (exit, navRequest, ended, entry) => {
      const stored = state({ exit, navRequest, terminated: true });
      expect(scorm2004AttemptEnded(stored)).toBe(ended);
      expect(scorm2004Entry(stored)).toBe(entry);
    },
  );
});

describe('scorm2004OpeningState', () => {
  it('starts a new attempt with the declared objectives when nothing is stored', () => {
    const opened = scorm2004OpeningState(null, ['main']);
    expect(opened).toEqual(newAttemptState(['main']));
    expect(opened.objectives.map((objective) => objective.id)).toEqual(['main']);
  });

  it('starts a new attempt when the stored one has ended', () => {
    const ended = state({
      exit: 'normal',
      terminated: true,
      location: 'page-4',
      totalTime: 'PT1H',
    });
    expect(scorm2004OpeningState(ended, ['main'])).toEqual(newAttemptState(['main']));
  });

  it('continues a suspended attempt, and resets what belongs to one session', () => {
    const stored = state({
      exit: 'suspend',
      terminated: true,
      location: 'page-4',
      totalTime: 'PT1H',
      navRequest: 'continue',
    });
    expect(scorm2004OpeningState(stored, ['ignored'])).toEqual({
      ...stored,
      exit: '',
      terminated: false,
      navRequest: '_none_',
    });
  });

  it('adds a session time left pending by a session that never called Terminate', () => {
    const stored = state({ totalTime: 'PT1H', sessionTime: 'PT5M' });
    const opened = scorm2004OpeningState(stored);
    expect(opened).toMatchObject({ totalTime: 'PT1H5M', sessionTime: null });
    expect(stored).toMatchObject({ totalTime: 'PT1H', sessionTime: 'PT5M' });
  });
});

describe('finishScorm2004Attempt (RTE 4.2.21 and 4.2.25)', () => {
  it('adds the session time to the total and marks the state as terminated', () => {
    const before = state({ totalTime: 'PT1H', sessionTime: 'PT30M' });
    expect(finishScorm2004Attempt(before)).toMatchObject({
      totalTime: 'PT1H30M',
      sessionTime: null,
      terminated: true,
    });
    expect(before).toMatchObject({ totalTime: 'PT1H', sessionTime: 'PT30M', terminated: false });
  });

  it('changes nothing more when applied twice', () => {
    const once = finishScorm2004Attempt(state({ totalTime: 'PT1H', sessionTime: 'PT30M' }));
    const twice = finishScorm2004Attempt(once, { measuredSessionSeconds: 600 });
    expect(twice).toEqual(once);
    expect(twice).not.toBe(once);
  });

  it('uses the measured time only when the SCO reported none (REQ_76.3)', () => {
    const silent = state({ totalTime: 'PT1H' });
    expect(finishScorm2004Attempt(silent, { measuredSessionSeconds: 90 }).totalTime).toBe(
      'PT1H1M30S',
    );
    const reported = state({ totalTime: 'PT1H', sessionTime: 'PT5S' });
    expect(finishScorm2004Attempt(reported, { measuredSessionSeconds: 90 }).totalTime).toBe(
      'PT1H5S',
    );
    expect(finishScorm2004Attempt(silent).totalTime).toBe('PT1H');
    expect(finishScorm2004Attempt(silent, { measuredSessionSeconds: null }).totalTime).toBe('PT1H');
  });

  it('leaves the statuses as the SCO set them', () => {
    const finished = finishScorm2004Attempt(state({ completionStatus: 'incomplete' }));
    expect(finished.completionStatus).toBe('incomplete');
    expect(finished.successStatus).toBe('unknown');
  });
});

describe('summariseScorm2004Attempt', () => {
  it('reports a new attempt as not completed, with nothing known', () => {
    expect(summariseScorm2004Attempt(state(), LEARNER)).toEqual({
      completionStatus: 'unknown',
      successStatus: 'unknown',
      progressMeasure: null,
      completed: false,
      success: 'unknown',
      scoreRaw: null,
      scoreScaled: null,
      totalTimeSeconds: 0,
      resumable: false,
      attemptEnded: false,
      countsForCredit: true,
    });
  });

  it('reports what the SCO said when the manifest sets no threshold', () => {
    const attempt = state({
      completionStatus: 'completed',
      successStatus: 'passed',
      progressMeasure: '0.4',
      score: { scaled: '0.85', raw: '17', min: '0', max: '20' },
      totalTime: 'PT1H1M1.5S',
      exit: 'normal',
      terminated: true,
    });
    expect(summariseScorm2004Attempt(attempt, LEARNER)).toEqual({
      completionStatus: 'completed',
      successStatus: 'passed',
      progressMeasure: 0.4,
      completed: true,
      success: 'passed',
      scoreRaw: 17,
      scoreScaled: 0.85,
      totalTimeSeconds: 3661.5,
      resumable: false,
      attemptEnded: true,
      countsForCredit: true,
    });
  });

  it('decides the statuses from the threshold and the passing score when they are set', () => {
    const attempt = state({
      completionStatus: 'completed',
      successStatus: 'passed',
      progressMeasure: '0.5',
      score: scored('0.5'),
    });
    const settings = { ...LEARNER, completionThreshold: 0.8, scaledPassingScore: 0.6 };
    expect(summariseScorm2004Attempt(attempt, settings)).toMatchObject({
      completionStatus: 'incomplete',
      successStatus: 'failed',
      completed: false,
      success: 'failed',
    });
  });

  it('records an attempt whose measures equal the thresholds as completed and passed (tables 4.2.4.1a, 4.2.22.1a)', () => {
    const attempt = state({ progressMeasure: '0.01234567', score: scored('0.01234567') });
    const settings = {
      ...LEARNER,
      completionThreshold: 0.01234567,
      scaledPassingScore: 0.01234567,
    };
    expect(summariseScorm2004Attempt(attempt, settings)).toMatchObject({
      completionStatus: 'completed',
      successStatus: 'passed',
    });
  });

  it('does not count passing as completing: the two are separate in SCORM 2004', () => {
    const attempt = state({ successStatus: 'passed' });
    expect(summariseScorm2004Attempt(attempt, LEARNER)).toMatchObject({
      completed: false,
      success: 'passed',
    });
  });

  it.each([
    // scaled, raw, min, max, scoreScaled
    ['-0.25', '10', '0', '20', -0.25],
    [null, '15', '0', '20', 0.75],
    [null, '33.3', null, null, null],
    [null, '15', '20', '10', null],
    [null, '150', '0', '100', null],
    [null, null, '0', '100', null],
  ] as const)(
    'scaled %s, raw %s, min %s, max %s: scoreScaled is %s',
    (scaled, raw, min, max, expected) => {
      const attempt = state({ score: { scaled, raw, min, max } });
      expect(summariseScorm2004Attempt(attempt, LEARNER).scoreScaled).toBe(expected);
    },
  );

  it.each([
    // resumable: the content asked to be resumed. attemptEnded: the next launch starts anew.
    [{ exit: 'suspend', terminated: true }, true, false],
    [{ exit: 'suspend', terminated: false }, true, false],
    [{ exit: 'normal', terminated: true }, false, true],
    [{ exit: '', terminated: true }, false, true],
    [{ exit: '', terminated: false }, false, false],
    [{ exit: '', navRequest: 'suspendAll', terminated: true }, true, false],
    [{ exit: 'time-out', navRequest: 'suspendAll', terminated: true }, false, true],
  ] as const)('with %j: resumable is %s and attemptEnded is %s', (changes, resumable, ended) => {
    const summary = summariseScorm2004Attempt(state(changes), LEARNER);
    expect(summary.resumable).toBe(resumable);
    expect(summary.attemptEnded).toBe(ended);
  });

  it.each([
    [{}, true],
    [{ mode: 'browse' }, false],
    [{ mode: 'review' }, false],
    [{ mode: 'review', credit: 'credit' }, false],
    [{ mode: 'browse', credit: 'credit' }, false],
    [{ credit: 'no-credit' }, false],
    [{ mode: 'review', credit: 'credit' }, false],
  ] as const)('with %j: countsForCredit is %s', (settings, countsForCredit) => {
    expect(summariseScorm2004Attempt(state(), { ...LEARNER, ...settings }).countsForCredit).toBe(
      countsForCredit,
    );
  });

  it('refuses settings the run-time would refuse', () => {
    expect(() =>
      summariseScorm2004Attempt(state(), { ...LEARNER, completionThreshold: 7 }),
    ).toThrow(RangeError);
  });

  it('has every field of the SCORM 1.2 summary, so the LMS can store both the same way', () => {
    const shared = [
      'completed',
      'success',
      'scoreRaw',
      'scoreScaled',
      'totalTimeSeconds',
      'resumable',
      'countsForCredit',
    ];
    const v2004 = summariseScorm2004Attempt(state(), LEARNER);
    const v12 = summariseScorm12Attempt(
      {
        lessonLocation: '',
        lessonStatus: 'not attempted',
        score: { raw: '', min: '', max: '' },
        totalTime: '0000:00:00.00',
        sessionTime: '',
        exit: '',
        suspendData: '',
        comments: '',
        objectives: [],
        interactions: [],
        preference: { audio: '0', language: '', speed: '0', text: '0' },
      },
      LEARNER,
    );
    expect(Object.keys(v2004)).toEqual(expect.arrayContaining(shared));
    expect(Object.keys(v12)).toEqual(expect.arrayContaining(shared));
    for (const key of shared) {
      expect(typeof v2004[key as keyof typeof v2004]).toBe(typeof v12[key as keyof typeof v12]);
    }
  });
});
