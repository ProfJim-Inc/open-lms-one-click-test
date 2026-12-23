import { describe, expect, it } from 'vitest';
import { newAttemptState } from '../../runtime/state.js';
import { type Scorm12AttemptState, type Scorm12LaunchSettings } from '../../runtime/types.js';
import { finishScorm12Attempt, scorm12Entry } from '../finish.js';

const LEARNER = { learnerId: 'learner-1', learnerName: 'Rivera, Sam' };

function state(changes: Partial<Scorm12AttemptState> = {}): Scorm12AttemptState {
  return { ...newAttemptState(), ...changes };
}

function scored(
  raw: string,
  lessonStatus: Scorm12AttemptState['lessonStatus'],
): Scorm12AttemptState {
  return state({ lessonStatus, score: { raw, min: '', max: '' } });
}

function statusAfter(
  before: Scorm12AttemptState,
  settings: Partial<Scorm12LaunchSettings> = {},
): string {
  return finishScorm12Attempt(before, { ...LEARNER, ...settings }).lessonStatus;
}

describe('scorm12Entry (RTE 3.4.4 cmi.core.entry and cmi.core.exit)', () => {
  it('is ab-initio when the attempt has no stored state', () => {
    expect(scorm12Entry(null)).toBe('ab-initio');
    expect(scorm12Entry(undefined)).toBe('ab-initio');
  });

  it('is resume when the last exit was suspend', () => {
    expect(scorm12Entry(state({ exit: 'suspend' }))).toBe('resume');
  });

  it.each(['', 'logout', 'time-out'] as const)('is "" when the last exit was %j', (exit) => {
    expect(scorm12Entry(state({ exit }))).toBe('');
  });
});

describe('finishScorm12Attempt: time (RTE 3.4.4 cmi.core.total_time)', () => {
  it('adds session_time to total_time and clears session_time', () => {
    const after = finishScorm12Attempt(
      state({ totalTime: '0001:10:00.00', sessionTime: '00:55:30.5' }),
      LEARNER,
    );
    expect(after.totalTime).toBe('0002:05:30.50');
    expect(after.sessionTime).toBe('');
  });

  it('lets hours pass 99 and pass 9999', () => {
    expect(
      finishScorm12Attempt(
        state({ totalTime: '0099:59:59.99', sessionTime: '00:00:00.01' }),
        LEARNER,
      ).totalTime,
    ).toBe('0100:00:00.00');
    expect(
      finishScorm12Attempt(
        state({ totalTime: '9999:30:00.00', sessionTime: '9999:30:00' }),
        LEARNER,
      ).totalTime,
    ).toBe('19999:00:00.00');
  });

  it('adds nothing when no session_time was sent', () => {
    expect(finishScorm12Attempt(state({ totalTime: '0003:00:00.00' }), LEARNER).totalTime).toBe(
      '0003:00:00.00',
    );
  });

  it('does not add the same session twice when applied twice', () => {
    const once = finishScorm12Attempt(state({ sessionTime: '00:30:00' }), LEARNER);
    const twice = finishScorm12Attempt(once, LEARNER);
    expect(twice).toEqual(once);
    expect(twice.totalTime).toBe('0000:30:00.00');
  });

  it('returns a new state and leaves its input untouched', () => {
    const before = state({ sessionTime: '00:30:00', objectives: [] });
    const frozen = JSON.stringify(before);
    const after = finishScorm12Attempt(before, LEARNER);
    expect(after).not.toBe(before);
    expect(after.objectives).not.toBe(before.objectives);
    expect(JSON.stringify(before)).toBe(frozen);
  });
});

describe('finishScorm12Attempt: lesson_status left at "not attempted" (RTE 3.4.4 cmi.core.lesson_status, Additional Behavior Requirements)', () => {
  it('becomes completed', () => {
    expect(statusAfter(state())).toBe('completed');
  });

  it('becomes completed for no-credit and for review mode as well', () => {
    expect(statusAfter(state(), { credit: 'no-credit' })).toBe('completed');
    expect(statusAfter(state(), { mode: 'review' })).toBe('completed');
  });

  it('then becomes passed or failed when there is a mastery score and the content set score.raw', () => {
    expect(statusAfter(scored('80', 'not attempted'), { masteryScore: 80 })).toBe('passed');
    expect(statusAfter(scored('79', 'not attempted'), { masteryScore: 80 })).toBe('failed');
  });

  it('stays completed when there is a mastery score but no score.raw', () => {
    expect(statusAfter(state(), { masteryScore: 80 })).toBe('completed');
  });

  it('becomes browsed in browse mode', () => {
    expect(statusAfter(state(), { mode: 'browse' })).toBe('browsed');
    expect(statusAfter(state(), { mode: 'browse', credit: 'no-credit' })).toBe('browsed');
  });
});

describe('finishScorm12Attempt: mastery score (RTE 3.4.4 cmi.core.lesson_status Usage, cmi.student_data.mastery_score)', () => {
  it.each([
    ['80', 80, 'passed'],
    ['80.0', 80, 'passed'],
    ['100', 80, 'passed'],
    ['79.99', 80, 'failed'],
    ['0', 80, 'failed'],
    ['0', 0, 'passed'],
    ['70.5', 70.5, 'passed'],
    ['70.49', 70.5, 'failed'],
  ])('raw %s against mastery %s is %s', (raw, masteryScore, expected) => {
    expect(statusAfter(scored(raw, 'completed'), { masteryScore })).toBe(expected);
  });

  it.each(['passed', 'failed', 'completed', 'incomplete', 'browsed'] as const)(
    'overrides the status %s the content set',
    (status) => {
      expect(statusAfter(scored('90', status), { masteryScore: 80 })).toBe('passed');
      expect(statusAfter(scored('10', status), { masteryScore: 80 })).toBe('failed');
    },
  );

  it.each(['passed', 'failed', 'completed', 'incomplete', 'browsed'] as const)(
    'leaves %s alone when there is no mastery score',
    (status) => {
      expect(statusAfter(scored('10', status))).toBe(status);
      expect(statusAfter(scored('10', status), { masteryScore: null })).toBe(status);
    },
  );

  it.each(['passed', 'failed', 'completed', 'incomplete'] as const)(
    'leaves %s alone when the content set no score.raw',
    (status) => {
      expect(statusAfter(state({ lessonStatus: status }), { masteryScore: 80 })).toBe(status);
    },
  );

  it.each(['passed', 'failed', 'completed', 'incomplete'] as const)(
    'leaves %s alone for no-credit',
    (status) => {
      expect(statusAfter(scored('10', status), { masteryScore: 80, credit: 'no-credit' })).toBe(
        status,
      );
    },
  );

  it.each(['browse', 'review'] as const)('leaves the status alone in %s mode', (mode) => {
    expect(statusAfter(scored('10', 'passed'), { masteryScore: 80, mode })).toBe('passed');
    expect(statusAfter(scored('95', 'failed'), { masteryScore: 80, mode })).toBe('failed');
  });

  it('compares against the mastery score exactly as it is served to content', () => {
    expect(statusAfter(scored('0', 'completed'), { masteryScore: 1e-11 })).toBe('failed');
    expect(statusAfter(scored('0.00000000001', 'completed'), { masteryScore: 1e-11 })).toBe(
      'passed',
    );
    expect(statusAfter(scored('0', 'completed'), { masteryScore: 1e-300 })).toBe('passed');
  });

  it('does not change the score', () => {
    const after = finishScorm12Attempt(scored('10', 'completed'), { ...LEARNER, masteryScore: 80 });
    expect(after.score).toEqual({ raw: '10', min: '', max: '' });
  });
});
