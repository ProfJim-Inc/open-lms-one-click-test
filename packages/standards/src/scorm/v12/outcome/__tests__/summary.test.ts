import { describe, expect, it } from 'vitest';
import { newAttemptState } from '../../runtime/state.js';
import { type Scorm12AttemptState, type Scorm12LaunchSettings } from '../../runtime/types.js';
import { summariseScorm12Attempt } from '../summary.js';

const LEARNER: Scorm12LaunchSettings = { learnerId: 'learner-1', learnerName: 'Rivera, Sam' };

function state(changes: Partial<Scorm12AttemptState> = {}): Scorm12AttemptState {
  return { ...newAttemptState(), ...changes };
}

function scaled(raw: string, min = '', max = ''): number | null {
  return summariseScorm12Attempt(state({ score: { raw, min, max } }), LEARNER).scoreScaled;
}

describe('summariseScorm12Attempt: completion and success', () => {
  it.each([
    ['passed', true, 'passed'],
    ['failed', true, 'failed'],
    ['completed', true, 'unknown'],
    ['incomplete', false, 'unknown'],
    ['browsed', false, 'unknown'],
    ['not attempted', false, 'unknown'],
  ] as const)('%s records completed=%s, success=%s', (lessonStatus, completed, success) => {
    const outcome = summariseScorm12Attempt(state({ lessonStatus }), LEARNER);
    expect(outcome).toMatchObject({ lessonStatus, completed, success });
  });
});

describe('summariseScorm12Attempt: score', () => {
  it('has no score when the content set none', () => {
    const outcome = summariseScorm12Attempt(state(), LEARNER);
    expect(outcome.scoreRaw).toBeNull();
    expect(outcome.scoreScaled).toBeNull();
  });

  it('reports the raw score as a number', () => {
    expect(
      summariseScorm12Attempt(state({ score: { raw: '85.7', min: '', max: '' } }), LEARNER)
        .scoreRaw,
    ).toBe(85.7);
    expect(
      summariseScorm12Attempt(state({ score: { raw: '0', min: '', max: '' } }), LEARNER).scoreRaw,
    ).toBe(0);
  });

  it('scales between min and max when both are set', () => {
    expect(scaled('5', '0', '10')).toBe(0.5);
    expect(scaled('30', '20', '40')).toBe(0.5);
    expect(scaled('20', '20', '40')).toBe(0);
    expect(scaled('40', '20', '40')).toBe(1);
    expect(scaled('85', '0', '100')).toBe(0.85);
  });

  it('assumes 0 and 100 for a missing min or max, the range the specification requires', () => {
    expect(scaled('85')).toBe(0.85);
    expect(scaled('0')).toBe(0);
    expect(scaled('100')).toBe(1);
    expect(scaled('40', '', '80')).toBe(0.5);
    expect(scaled('60', '20', '')).toBe(0.5);
  });

  it('gives no scaled score when min and max do not form a range', () => {
    expect(scaled('50', '50', '50')).toBeNull();
    expect(scaled('50', '80', '20')).toBeNull();
    expect(scaled('0', '0', '0')).toBeNull();
  });

  it('gives no scaled score when raw lies outside min and max', () => {
    expect(scaled('90', '0', '80')).toBeNull();
    expect(scaled('10', '20', '80')).toBeNull();
  });

  it('does not produce floating point noise for ordinary scores', () => {
    expect(scaled('70')).toBe(0.7);
    expect(scaled('33.3')).toBe(0.333);
    expect(scaled('1', '0', '3')).toBeCloseTo(1 / 3, 10);
  });
});

describe('summariseScorm12Attempt: time, resume and credit', () => {
  it('reports total time in seconds', () => {
    expect(
      summariseScorm12Attempt(state({ totalTime: '0001:30:15.50' }), LEARNER).totalTimeSeconds,
    ).toBe(5415.5);
    expect(summariseScorm12Attempt(state(), LEARNER).totalTimeSeconds).toBe(0);
    expect(
      summariseScorm12Attempt(state({ totalTime: '10000:00:00.00' }), LEARNER).totalTimeSeconds,
    ).toBe(36_000_000);
  });

  it('does not count session time that has not been added to the total yet', () => {
    expect(
      summariseScorm12Attempt(
        state({ totalTime: '0000:10:00.00', sessionTime: '00:05:00' }),
        LEARNER,
      ).totalTimeSeconds,
    ).toBe(600);
  });

  it('is resumable only when the content exited with suspend', () => {
    expect(summariseScorm12Attempt(state({ exit: 'suspend' }), LEARNER).resumable).toBe(true);
    for (const exit of ['', 'logout', 'time-out'] as const) {
      expect(summariseScorm12Attempt(state({ exit }), LEARNER).resumable).toBe(false);
    }
  });

  it('counts for credit only in normal mode with credit', () => {
    const counts = (settings: Partial<Scorm12LaunchSettings>): boolean =>
      summariseScorm12Attempt(state({ lessonStatus: 'passed' }), { ...LEARNER, ...settings })
        .countsForCredit;
    expect(counts({})).toBe(true);
    expect(counts({ credit: 'credit', mode: 'normal' })).toBe(true);
    expect(counts({ credit: 'no-credit' })).toBe(false);
    expect(counts({ mode: 'browse' })).toBe(false);
    expect(counts({ mode: 'review' })).toBe(false);
    expect(counts({ mode: 'browse', credit: 'no-credit' })).toBe(false);
  });

  it('still reports what happened when the attempt does not count for credit', () => {
    const outcome = summariseScorm12Attempt(
      state({ lessonStatus: 'passed', score: { raw: '90', min: '', max: '' } }),
      { ...LEARNER, credit: 'no-credit' },
    );
    expect(outcome).toMatchObject({
      completed: true,
      success: 'passed',
      scoreRaw: 90,
      countsForCredit: false,
    });
  });

  it('summarises a finished session end to end', () => {
    const outcome = summariseScorm12Attempt(
      state({
        lessonStatus: 'passed',
        score: { raw: '45', min: '0', max: '50' },
        totalTime: '0000:42:10.00',
        exit: '',
      }),
      { ...LEARNER, masteryScore: 80 },
    );
    expect(outcome).toEqual({
      lessonStatus: 'passed',
      completed: true,
      success: 'passed',
      scoreRaw: 45,
      scoreScaled: 0.9,
      totalTimeSeconds: 2530,
      resumable: false,
      countsForCredit: true,
    });
  });
});
