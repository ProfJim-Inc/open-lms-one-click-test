import { describe, expect, it } from 'vitest';
import { createScorm2004Api } from '../api.js';
import { type Scorm2004Api, type Scorm2004LaunchSettings } from '../types.js';

const LEARNER = { learnerId: 'learner-1', learnerName: 'Sam Sample' };

function running(settings: Partial<Scorm2004LaunchSettings> = {}): Scorm2004Api {
  const lms = createScorm2004Api({ settings: { ...LEARNER, ...settings } });
  lms.Initialize('');
  return lms;
}

/** The value and the error code of one GetValue call. */
function get(lms: Scorm2004Api, element: string): [string, string] {
  return [lms.GetValue(element), lms.GetLastError()];
}

/** The result and the error code of one SetValue call. */
function set(lms: Scorm2004Api, element: string, value: string): [string, string] {
  return [lms.SetValue(element, value), lms.GetLastError()];
}

const OK: [string, string] = ['true', '0'];
const refusedWith = (code: string): [string, string] => ['false', code];
const noValue = (code: string): [string, string] => ['', code];

describe('values the LMS provides (RTE 4.2)', () => {
  it.each([
    ['cmi._version', '1.0'],
    ['cmi.learner_id', 'learner-1'],
    ['cmi.learner_name', 'Sam Sample'],
    ['cmi.credit', 'credit'],
    ['cmi.mode', 'normal'],
    ['cmi.entry', 'ab-initio'],
    ['cmi.total_time', 'PT0S'],
    ['cmi.time_limit_action', 'continue,no message'],
  ])('%s is "%s" on a first launch with no settings, and read only', (element, value) => {
    const lms = running();
    expect(get(lms, element)).toEqual([value, '0']);
    expect(set(lms, element, value)).toEqual(refusedWith('404'));
  });

  it.each([
    ['cmi.launch_data'],
    ['cmi.max_time_allowed'],
    ['cmi.completion_threshold'],
    ['cmi.scaled_passing_score'],
  ])('%s has no value (403) unless the launch gives one, and is read only', (element) => {
    const lms = running();
    expect(get(lms, element)).toEqual(noValue('403'));
    expect(set(lms, element, '0.5')).toEqual(refusedWith('404'));
  });

  it('serves the launch settings', () => {
    const lms = running({
      credit: 'no-credit',
      mode: 'review',
      launchData: 'theme=light',
      maxTimeAllowed: 'PT45M',
      timeLimitAction: 'exit,message',
      completionThreshold: 0.8,
      scaledPassingScore: 0.6,
    });
    expect(lms.GetValue('cmi.credit')).toBe('no-credit');
    expect(lms.GetValue('cmi.mode')).toBe('review');
    expect(lms.GetValue('cmi.launch_data')).toBe('theme=light');
    expect(lms.GetValue('cmi.max_time_allowed')).toBe('PT45M');
    expect(lms.GetValue('cmi.time_limit_action')).toBe('exit,message');
    expect(lms.GetValue('cmi.completion_threshold')).toBe('0.8');
    expect(lms.GetValue('cmi.scaled_passing_score')).toBe('0.6');
  });

  it.each(['browse', 'review'] as const)(
    'gives no credit in %s mode even when the launch asks for credit (RTE 4.2.16.1, table 4.2.16.1a)',
    (mode) => {
      expect(running({ mode, credit: 'credit' }).GetValue('cmi.credit')).toBe('no-credit');
    },
  );

  it('gives no credit in browse and review mode unless told otherwise (RTE 4.2.16.1)', () => {
    expect(running({ mode: 'browse' }).GetValue('cmi.credit')).toBe('no-credit');
    expect(running({ mode: 'review' }).GetValue('cmi.credit')).toBe('no-credit');
    expect(running({ mode: 'normal' }).GetValue('cmi.credit')).toBe('credit');
  });

  // Tables 4.2.4.1a and 4.2.22.1a compare with "greater than or equal to", so a measure equal to
  // its threshold passes, and the SCO is served the threshold the LMS compares with.
  it.each([0.01234567, 0.123456789, 0.99999999, 0.3, 1 / 3, -0.0000001])(
    'passes a measure equal to a threshold of %s, and serves that threshold',
    (threshold) => {
      const lms = running({
        completionThreshold: Math.abs(threshold),
        scaledPassingScore: threshold,
      });
      const served = [
        lms.GetValue('cmi.completion_threshold'),
        lms.GetValue('cmi.scaled_passing_score'),
      ];
      expect(served.map(Number)).toEqual([Math.abs(threshold), threshold]);
      lms.SetValue('cmi.progress_measure', served[0] ?? '');
      lms.SetValue('cmi.score.scaled', served[1] ?? '');
      expect(lms.GetValue('cmi.completion_status')).toBe('completed');
      expect(lms.GetValue('cmi.success_status')).toBe('passed');
    },
  );

  it('writes a tiny threshold as a plain decimal, never in exponent form', () => {
    const lms = running({ completionThreshold: 0.0000001, scaledPassingScore: -0.0000001 });
    expect(lms.GetValue('cmi.completion_threshold')).toBe('0.0000001');
    expect(lms.GetValue('cmi.scaled_passing_score')).toBe('-0.0000001');
    expect(running({ scaledPassingScore: -0 }).GetValue('cmi.scaled_passing_score')).toBe('0');
  });

  it.each([
    ['a completion threshold above 1', { completionThreshold: 1.5 }],
    ['a negative completion threshold', { completionThreshold: -0.1 }],
    ['a passing score above 1', { scaledPassingScore: 2 }],
    ['a passing score below -1', { scaledPassingScore: -1.5 }],
    ['a passing score that is not a number', { scaledPassingScore: Number.NaN }],
    ['a time limit that is not a duration', { maxTimeAllowed: '00:45:00' }],
    ['a suspend data limit under the 64000 the standard requires', { maxSuspendDataLength: 4096 }],
    ['an objective id that is not an identifier', { objectiveIds: ['has space'] }],
    ['the same objective id twice', { objectiveIds: ['a', 'a'] }],
    [
      'more objective ids than the LMS keeps objectives',
      { objectiveIds: Array.from({ length: 401 }, (_unused, n) => `objective-${n}`) },
    ],
  ])('refuses to start with %s', (_label, settings) => {
    expect(() => running(settings)).toThrow(RangeError);
  });
});

describe('write-only elements (RTE 4.2.8 and 4.2.21)', () => {
  it.each(['time-out', 'suspend', 'logout', 'normal', ''])('accepts cmi.exit "%s"', (value) => {
    expect(set(running(), 'cmi.exit', value)).toEqual(OK);
  });

  it('refuses a cmi.exit outside the vocabulary with 406', () => {
    expect(set(running(), 'cmi.exit', 'Suspend')).toEqual(refusedWith('406'));
  });

  it('accepts a timeinterval as cmi.session_time and refuses anything else with 406', () => {
    const lms = running();
    expect(set(lms, 'cmi.session_time', 'PT1H5M')).toEqual(OK);
    expect(set(lms, 'cmi.session_time', '01:05:00')).toEqual(refusedWith('406'));
    expect(set(lms, 'cmi.session_time', '')).toEqual(refusedWith('406'));
  });

  it.each(['cmi.exit', 'cmi.session_time'])('refuses to read %s with 405', (element) => {
    const lms = running();
    lms.SetValue('cmi.exit', 'suspend');
    lms.SetValue('cmi.session_time', 'PT1M');
    expect(get(lms, element)).toEqual(noValue('405'));
  });
});

describe('completion and success status (RTE 4.2.4 and 4.2.22)', () => {
  it('starts as unknown', () => {
    const lms = running();
    expect(get(lms, 'cmi.completion_status')).toEqual(['unknown', '0']);
    expect(get(lms, 'cmi.success_status')).toEqual(['unknown', '0']);
  });

  it.each(['completed', 'incomplete', 'not attempted', 'unknown'])(
    'keeps completion status "%s"',
    (value) => {
      const lms = running();
      expect(set(lms, 'cmi.completion_status', value)).toEqual(OK);
      expect(lms.GetValue('cmi.completion_status')).toBe(value);
    },
  );

  it.each(['passed', 'failed', 'unknown'])('keeps success status "%s"', (value) => {
    const lms = running();
    expect(set(lms, 'cmi.success_status', value)).toEqual(OK);
    expect(lms.GetValue('cmi.success_status')).toBe(value);
  });

  it.each([
    ['cmi.completion_status', 'passed'],
    ['cmi.completion_status', 'Completed'],
    ['cmi.completion_status', ''],
    ['cmi.success_status', 'completed'],
    ['cmi.success_status', ''],
  ])('refuses %s "%s" with 406 and keeps the old value', (element, value) => {
    const lms = running();
    expect(set(lms, element, value)).toEqual(refusedWith('406'));
    expect(lms.GetValue(element)).toBe('unknown');
  });

  it('decides completion from the threshold and the progress measure (REQ_59.5)', () => {
    const lms = running({ completionThreshold: 0.8 });
    lms.SetValue('cmi.completion_status', 'completed');
    expect(lms.GetValue('cmi.completion_status')).toBe('unknown');
    lms.SetValue('cmi.progress_measure', '0.79');
    expect(lms.GetValue('cmi.completion_status')).toBe('incomplete');
    lms.SetValue('cmi.progress_measure', '0.8');
    expect(lms.GetValue('cmi.completion_status')).toBe('completed');
  });

  it('decides success from the passing score and the scaled score (REQ_77.5)', () => {
    const lms = running({ scaledPassingScore: 0.6 });
    lms.SetValue('cmi.success_status', 'passed');
    expect(lms.GetValue('cmi.success_status')).toBe('unknown');
    lms.SetValue('cmi.score.scaled', '0.59');
    expect(lms.GetValue('cmi.success_status')).toBe('failed');
    lms.SetValue('cmi.score.scaled', '0.6');
    expect(lms.GetValue('cmi.success_status')).toBe('passed');
  });

  it('leaves the status to the SCO when the manifest sets no threshold or passing score', () => {
    const lms = running();
    lms.SetValue('cmi.progress_measure', '0.1');
    lms.SetValue('cmi.score.scaled', '0.1');
    lms.SetValue('cmi.completion_status', 'completed');
    lms.SetValue('cmi.success_status', 'passed');
    expect(lms.GetValue('cmi.completion_status')).toBe('completed');
    expect(lms.GetValue('cmi.success_status')).toBe('passed');
  });
});

describe('elements with no value until the SCO sets one (error 403)', () => {
  it.each([
    ['cmi.location', 'page-2'],
    ['cmi.suspend_data', '{"page":2}'],
    ['cmi.progress_measure', '0.5'],
    ['cmi.score.scaled', '0.5'],
    ['cmi.score.raw', '50'],
    ['cmi.score.min', '0'],
    ['cmi.score.max', '100'],
  ])('%s', (element, value) => {
    const lms = running();
    expect(get(lms, element)).toEqual(noValue('403'));
    expect(set(lms, element, value)).toEqual(OK);
    expect(get(lms, element)).toEqual([value, '0']);
  });

  it('tells an empty string that was set from a value that was never set', () => {
    const lms = running();
    expect(set(lms, 'cmi.location', '')).toEqual(OK);
    expect(get(lms, 'cmi.location')).toEqual(['', '0']);
  });
});

describe('numbers (real(10,7))', () => {
  it.each([
    ['cmi.progress_measure', 'half', '406'],
    ['cmi.progress_measure', '', '406'],
    ['cmi.progress_measure', '1e', '406'],
    ['cmi.progress_measure', '2e0', '407'],
    [`cmi.score.raw`, `0.${'0'.repeat(60)}`, '406'],
    ['cmi.progress_measure', '1.1', '407'],
    ['cmi.progress_measure', '-0.1', '407'],
    ['cmi.score.scaled', 'high', '406'],
    ['cmi.score.scaled', '1.01', '407'],
    ['cmi.score.scaled', '-1.01', '407'],
    ['cmi.score.raw', 'ten', '406'],
    ['cmi.score.min', '', '406'],
    ['cmi.score.max', '1,5', '406'],
  ])('refuses %s "%s" with %s', (element, value, code) => {
    const lms = running();
    expect(set(lms, element, value)).toEqual(refusedWith(code));
    expect(get(lms, element)).toEqual(noValue('403'));
  });

  it.each([
    ['cmi.progress_measure', '0'],
    ['cmi.progress_measure', '1'],
    ['cmi.progress_measure', '1e-1'],
    ['cmi.progress_measure', '5.551115123125783e-17'],
    ['cmi.score.scaled', '-1'],
    ['cmi.score.scaled', '1'],
    ['cmi.score.raw', '-250.5'],
    ['cmi.score.max', '100000'],
  ])('accepts %s "%s"', (element, value) => {
    expect(set(running(), element, value)).toEqual(OK);
  });
});

describe('text longer than the standard requires the LMS to keep (RTE 3.1.7.6.7, REQ_7.15)', () => {
  it('keeps 1000 characters of cmi.location', () => {
    const lms = running();
    expect(set(lms, 'cmi.location', 'x'.repeat(1000))).toEqual(OK);
    expect(lms.GetDiagnostic('')).toBe(lms.GetErrorString('0'));
    expect(lms.GetValue('cmi.location')).toHaveLength(1000);
  });

  // RTE 4.1.1.7: an SPM is a number of characters, not of UTF-16 code units.
  it('counts a character that takes two places once, and never cuts through it', () => {
    const lms = running();
    expect(set(lms, 'cmi.location', `${'x'.repeat(999)}\u{1F600}`)).toEqual(OK);
    expect(lms.GetValue('cmi.location')).toBe(`${'x'.repeat(999)}\u{1F600}`);
    expect(lms.GetDiagnostic('')).toBe(lms.GetErrorString('0'));
    expect(set(lms, 'cmi.location', `${'x'.repeat(999)}\u{1F600}y`)).toEqual(OK);
    expect(lms.GetValue('cmi.location')).toBe(`${'x'.repeat(999)}\u{1F600}`);
  });

  it('keeps 64000 characters of cmi.suspend_data when the last takes two places', () => {
    const lms = running();
    const value = `${'x'.repeat(63_999)}\u{1F600}`;
    expect(set(lms, 'cmi.suspend_data', value)).toEqual(OK);
    expect(lms.GetValue('cmi.suspend_data')).toBe(value);
  });

  it('cuts a longer cmi.location, reports success, and says so in GetDiagnostic', () => {
    const lms = running();
    expect(set(lms, 'cmi.location', 'x'.repeat(1001))).toEqual(OK);
    expect(lms.GetDiagnostic('')).toContain('1000');
    expect(lms.GetValue('cmi.location')).toHaveLength(1000);
  });

  it('keeps 64000 characters of cmi.suspend_data and cuts what is over', () => {
    const lms = running();
    expect(set(lms, 'cmi.suspend_data', 'x'.repeat(64000))).toEqual(OK);
    expect(lms.GetValue('cmi.suspend_data')).toHaveLength(64000);
    expect(set(lms, 'cmi.suspend_data', 'y'.repeat(64001))).toEqual(OK);
    expect(lms.GetDiagnostic('')).toContain('64000');
    expect(lms.GetValue('cmi.suspend_data')).toBe('y'.repeat(64000));
  });

  it('keeps more suspend data when the launch raises the limit', () => {
    const lms = running({ maxSuspendDataLength: 200_000 });
    lms.SetValue('cmi.suspend_data', 'x'.repeat(150_000));
    expect(lms.GetValue('cmi.suspend_data')).toHaveLength(150_000);
  });
});

describe('learner preference (RTE 4.2.13)', () => {
  it.each([
    ['cmi.learner_preference.audio_level', '1'],
    ['cmi.learner_preference.language', ''],
    ['cmi.learner_preference.delivery_speed', '1'],
    ['cmi.learner_preference.audio_captioning', '0'],
  ])('%s starts as "%s"', (element, value) => {
    expect(get(running(), element)).toEqual([value, '0']);
  });

  it.each([
    ['cmi.learner_preference.audio_level', '0'],
    ['cmi.learner_preference.audio_level', '2.5'],
    ['cmi.learner_preference.language', 'en-GB'],
    ['cmi.learner_preference.language', ''],
    ['cmi.learner_preference.delivery_speed', '0.5'],
    ['cmi.learner_preference.audio_captioning', '-1'],
    ['cmi.learner_preference.audio_captioning', '1'],
  ])('accepts %s "%s"', (element, value) => {
    const lms = running();
    expect(set(lms, element, value)).toEqual(OK);
    expect(lms.GetValue(element)).toBe(value);
  });

  it.each([
    ['cmi.learner_preference.audio_level', 'loud', '406'],
    ['cmi.learner_preference.audio_level', '-1', '407'],
    ['cmi.learner_preference.language', 'english!', '406'],
    ['cmi.learner_preference.delivery_speed', 'fast', '406'],
    ['cmi.learner_preference.delivery_speed', '-0.5', '407'],
    ['cmi.learner_preference.audio_captioning', '2', '406'],
    ['cmi.learner_preference.audio_captioning', 'on', '406'],
  ])('refuses %s "%s" with %s', (element, value, code) => {
    expect(set(running(), element, value)).toEqual(refusedWith(code));
  });
});

describe('names that are not data model elements', () => {
  it.each([
    'cmi.nothing',
    'cmi.core.lesson_status',
    'cmi',
    'cmi.',
    'cmi.score',
    'cmi.learner_preference',
    'cmi.location.',
    'cmi.location.extra',
    'CMI.location',
    'cmi.Location',
    ' cmi.location',
    'lesson_location',
    'adl',
    'adl.nav',
    'cmi._children',
  ])('%s is undefined (401) for GetValue and SetValue', (element) => {
    const lms = running();
    expect(get(lms, element)).toEqual(noValue('401'));
    expect(set(lms, element, 'x')).toEqual(refusedWith('401'));
  });

  it('reports an empty name with 301 for GetValue and 351 for SetValue (RTE 3.1.7.6.5)', () => {
    const lms = running();
    expect(get(lms, '')).toEqual(noValue('301'));
    expect(set(lms, '', 'x')).toEqual(refusedWith('351'));
  });
});

describe('keywords (RTE 4.1.1.3 and 3.1.7.6)', () => {
  it.each([
    ['cmi.score._children', 'scaled,raw,min,max'],
    ['cmi.learner_preference._children', 'audio_level,language,delivery_speed,audio_captioning'],
    ['cmi.comments_from_learner._children', 'comment,location,timestamp'],
    ['cmi.comments_from_lms._children', 'comment,location,timestamp'],
    [
      'cmi.objectives._children',
      'id,score,success_status,completion_status,progress_measure,description',
    ],
    [
      'cmi.interactions._children',
      'id,type,objectives,timestamp,correct_responses,weighting,learner_response,result,latency,description',
    ],
  ])('%s lists the children, and is read only', (element, value) => {
    const lms = running();
    expect(get(lms, element)).toEqual([value, '0']);
    expect(set(lms, element, value)).toEqual(refusedWith('404'));
  });

  it.each([
    'cmi.location._children',
    'cmi.completion_status._children',
    'cmi.learner_id._children',
    'cmi.exit._children',
  ])('%s is refused with 301, because the element has no children', (element) => {
    expect(get(running(), element)).toEqual(noValue('301'));
  });

  it.each(['cmi.location._count', 'cmi.score._count', 'cmi.learner_preference._count'])(
    '%s is refused with 301, because the element is not a collection',
    (element) => {
      expect(get(running(), element)).toEqual(noValue('301'));
    },
  );

  it.each(['cmi.score._version', 'cmi.objectives._version', 'cmi.location._version'])(
    '%s is refused with 301, because only cmi has a version',
    (element) => {
      expect(get(running(), element)).toEqual(noValue('301'));
    },
  );

  it.each([
    'cmi.objectives._count',
    'cmi.interactions._count',
    'cmi.comments_from_learner._count',
    'cmi.comments_from_lms._count',
  ])('%s starts at 0 and is read only', (element) => {
    const lms = running();
    expect(get(lms, element)).toEqual(['0', '0']);
    expect(set(lms, element, '5')).toEqual(refusedWith('404'));
  });

  it.each([
    'cmi.objectives._count._children',
    'cmi.score._children._count',
    'cmi._version._version',
    'cmi.nothing._children',
    'cmi.nothing._count',
  ])('%s is undefined (401)', (element) => {
    const lms = running();
    expect(get(lms, element)).toEqual(noValue('401'));
    expect(set(lms, element, 'x')).toEqual(refusedWith('401'));
  });
});
