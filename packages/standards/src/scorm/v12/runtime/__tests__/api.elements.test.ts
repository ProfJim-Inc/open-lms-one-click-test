import { describe, expect, it } from 'vitest';
import { createScorm12Api } from '../api.js';
import { type Scorm12Api, type Scorm12LaunchSettings } from '../types.js';

const SETTINGS: Scorm12LaunchSettings = { learnerId: 'learner-1', learnerName: 'Rivera, Sam' };

function running(settings: Partial<Scorm12LaunchSettings> = {}): Scorm12Api {
  const api = createScorm12Api({ settings: { ...SETTINGS, ...settings } });
  api.LMSInitialize('');
  return api;
}

function get(api: Scorm12Api, element: string): [string, string] {
  return [api.LMSGetValue(element), api.LMSGetLastError()];
}

function set(api: Scorm12Api, element: string, value: string): [string, string] {
  return [api.LMSSetValue(element, value), api.LMSGetLastError()];
}

const OK = '0';

describe('initial values on a first launch (RTE 3.4.4)', () => {
  it.each([
    ['cmi.core.student_id', 'learner-1'],
    ['cmi.core.student_name', 'Rivera, Sam'],
    ['cmi.core.lesson_location', ''],
    ['cmi.core.credit', 'credit'],
    ['cmi.core.lesson_status', 'not attempted'],
    ['cmi.core.entry', 'ab-initio'],
    ['cmi.core.score.raw', ''],
    ['cmi.core.score.min', ''],
    ['cmi.core.score.max', ''],
    ['cmi.core.total_time', '0000:00:00.00'],
    ['cmi.core.lesson_mode', 'normal'],
    ['cmi.suspend_data', ''],
    ['cmi.launch_data', ''],
    ['cmi.comments', ''],
    ['cmi.comments_from_lms', ''],
    ['cmi.objectives._count', '0'],
    ['cmi.interactions._count', '0'],
    ['cmi.student_data.mastery_score', ''],
    ['cmi.student_data.max_time_allowed', ''],
    ['cmi.student_data.time_limit_action', ''],
    ['cmi.student_preference.audio', '0'],
    ['cmi.student_preference.language', ''],
    ['cmi.student_preference.speed', '0'],
    ['cmi.student_preference.text', '0'],
  ])('%s is %j', (element, value) => {
    expect(get(running(), element)).toEqual([value, OK]);
  });

  it('serves the launch settings', () => {
    const api = running({
      credit: 'no-credit',
      mode: 'browse',
      masteryScore: 70.5,
      maxTimeAllowed: '00:45:00',
      timeLimitAction: 'exit,no message',
      launchData: 'theme=light',
      commentsFromLms: 'Good luck',
    });
    expect(get(api, 'cmi.core.credit')).toEqual(['no-credit', OK]);
    expect(get(api, 'cmi.core.lesson_mode')).toEqual(['browse', OK]);
    expect(get(api, 'cmi.student_data.mastery_score')).toEqual(['70.5', OK]);
    expect(get(api, 'cmi.student_data.max_time_allowed')).toEqual(['00:45:00', OK]);
    expect(get(api, 'cmi.student_data.time_limit_action')).toEqual(['exit,no message', OK]);
    expect(get(api, 'cmi.launch_data')).toEqual(['theme=light', OK]);
    expect(get(api, 'cmi.comments_from_lms')).toEqual(['Good luck', OK]);
  });

  // RTE 3.4.4, cmi.core.lesson_status: passed when the raw score is equal to or greater than the
  // mastery score, so the served mastery score must compare equal to the one the LMS keeps.
  it.each([80, 70.5, 100 / 3, 0.0000001])(
    'passes a raw score equal to the served mastery score %s',
    (masteryScore) => {
      const api = running({ masteryScore });
      api.LMSSetValue('cmi.core.score.raw', api.LMSGetValue('cmi.student_data.mastery_score'));
      api.LMSSetValue('cmi.core.lesson_status', 'completed');
      api.LMSFinish('');
      expect(api.snapshot().lessonStatus).toBe('passed');
    },
  );

  // The 1.2 RTE leaves credit to the LMS, but defines browse as a preview not taken for a grade
  // and review as a look back after grading, and its launch steps tie the mode to the credit.
  it.each(['browse', 'review'] as const)(
    'serves no-credit in %s mode even when the launch asks for credit',
    (mode) => {
      expect(get(running({ mode, credit: 'credit' }), 'cmi.core.credit')).toEqual([
        'no-credit',
        OK,
      ]);
    },
  );

  it('serves a very small mastery score as a CMIDecimal, never in exponent form', () => {
    const api = running({ masteryScore: 0.0000001 });
    expect(api.LMSGetValue('cmi.student_data.mastery_score')).toBe('0.0000001');
    expect(running({ masteryScore: 33.333 }).LMSGetValue('cmi.student_data.mastery_score')).toBe(
      '33.333',
    );
    expect(running({ masteryScore: 100 }).LMSGetValue('cmi.student_data.mastery_score')).toBe(
      '100',
    );
  });

  it.each([
    [1e-11, '0.00000000001'],
    [1.5e-7, '0.00000015'],
    [0.000001, '0.000001'],
    [99.99999999999, '99.99999999999'],
  ])(
    'serves the mastery score %s as %s, the same value the finish rule compares',
    (score, text) => {
      const api = running({ masteryScore: score });
      expect(api.LMSGetValue('cmi.student_data.mastery_score')).toBe(text);
      expect(Number(text)).toBe(score);
    },
  );

  it('serves a whole-number mastery score without a decimal point', () => {
    expect(running({ masteryScore: 80 }).LMSGetValue('cmi.student_data.mastery_score')).toBe('80');
    expect(running({ masteryScore: 0 }).LMSGetValue('cmi.student_data.mastery_score')).toBe('0');
  });
});

describe('keywords (RTE 3.4.1.2)', () => {
  it.each([
    [
      'cmi.core._children',
      'student_id,student_name,lesson_location,credit,lesson_status,entry,score,total_time,lesson_mode,exit,session_time',
    ],
    ['cmi.core.score._children', 'raw,min,max'],
    ['cmi.objectives._children', 'id,score,status'],
    ['cmi.objectives.0.score._children', 'raw,min,max'],
    ['cmi.student_data._children', 'mastery_score,max_time_allowed,time_limit_action'],
    ['cmi.student_preference._children', 'audio,language,speed,text'],
    [
      'cmi.interactions._children',
      'id,objectives,time,type,correct_responses,weighting,student_response,result,latency',
    ],
    [
      'cmi._children',
      'core,suspend_data,launch_data,comments,comments_from_lms,objectives,student_data,student_preference,interactions',
    ],
    ['cmi._version', '3.4'],
  ])('%s returns %j', (element, value) => {
    expect(get(running(), element)).toEqual([value, OK]);
  });

  it.each([
    'cmi.core.student_id._children',
    'cmi.suspend_data._children',
    'cmi.core.score.raw._children',
    'cmi.objectives.0.id._children',
    'cmi.interactions.0._children',
    'cmi.interactions.0.objectives._children',
  ])('%s returns "" with 202: the element cannot have children', (element) => {
    expect(get(running(), element)).toEqual(['', '202']);
  });

  it.each([
    'cmi.core._count',
    'cmi.core.score._count',
    'cmi.suspend_data._count',
    'cmi.student_data._count',
    'cmi.objectives.0.score._count',
    'cmi._count',
  ])('%s returns "" with 203: the element is not an array', (element) => {
    expect(get(running(), element)).toEqual(['', '203']);
  });

  it.each([
    'cmi.zip._children',
    'cmi.core.zip_code._children',
    'cmi.zip._count',
    'cmi.core._version',
    'cmi.objectives._version',
    'cmi._children._children',
  ])('%s returns "" with 201: there is no such element', (element) => {
    expect(get(running(), element)).toEqual(['', '201']);
  });

  it.each([
    'cmi.core._children',
    'cmi.core.score._children',
    'cmi.objectives._children',
    'cmi.objectives._count',
    'cmi.interactions._count',
    'cmi.interactions.0.objectives._count',
    'cmi.interactions.0.correct_responses._count',
    'cmi._version',
    'cmi._children',
    'cmi.core._count',
    'cmi.core.student_id._children',
  ])('setting the keyword %s returns "false" with 402', (element) => {
    expect(set(running(), element, 'x')).toEqual(['false', '402']);
  });

  it('setting a keyword on an unknown element is 201, not 402', () => {
    expect(set(running(), 'cmi.zip._children', 'x')).toEqual(['false', '201']);
  });
});

describe('unknown elements and other data models (RTE 3.3.3)', () => {
  it.each([
    'cmi.core.zip_code',
    'cmi.core',
    'cmi.core.score',
    'cmi',
    'cmi.',
    'cmi..core',
    'cmi.core.',
    'cmi.objectives',
    'cmi.objectives.0',
    'cmi.student_preferences.audio',
    'cmi.core.Lesson_Status',
    'cmi.core.lesson_status ',
    'cmi.core.score.raw.extra',
    '',
  ])('LMSGetValue(%j) returns "" with 201', (element) => {
    expect(get(running(), element)).toEqual(['', '201']);
  });

  it.each(['cmi.core.zip_code', 'cmi.core', 'cmi', '', 'cmi.core.score'])(
    'LMSSetValue(%j) returns "false" with 201',
    (element) => {
      expect(set(running(), element, 'x')).toEqual(['false', '201']);
    },
  );

  it.each([
    'xyz.score.result',
    'adl.nav.request',
    'core.lesson_status',
    'lesson_status',
    'CMI.core.lesson_status',
  ])('%s is outside the cmi data model: 401', (element) => {
    expect(get(running(), element)).toEqual(['', '401']);
    expect(set(running(), element, 'x')).toEqual(['false', '401']);
  });

  it('does not resolve names inherited from Object', () => {
    const api = running();
    expect(get(api, 'cmi.constructor')).toEqual(['', '201']);
    expect(get(api, 'cmi.__proto__')).toEqual(['', '201']);
    expect(get(api, 'cmi.core.toString')).toEqual(['', '201']);
    expect(set(api, 'cmi.core.__proto__', 'x')).toEqual(['false', '201']);
  });
});

describe('read-only elements (error 403)', () => {
  it.each([
    'cmi.core.student_id',
    'cmi.core.student_name',
    'cmi.core.credit',
    'cmi.core.entry',
    'cmi.core.total_time',
    'cmi.core.lesson_mode',
    'cmi.launch_data',
    'cmi.comments_from_lms',
    'cmi.student_data.mastery_score',
    'cmi.student_data.max_time_allowed',
    'cmi.student_data.time_limit_action',
  ])('LMSSetValue(%s) returns "false" with 403 and changes nothing', (element) => {
    const api = running();
    const before = api.LMSGetValue(element);
    expect(set(api, element, 'credit')).toEqual(['false', '403']);
    expect(api.LMSGetValue(element)).toBe(before);
  });
});

describe('write-only elements (error 404)', () => {
  it.each([
    ['cmi.core.exit', 'suspend'],
    ['cmi.core.session_time', '00:10:00'],
  ])('LMSGetValue(%s) returns "" with 404, before and after it is set', (element, value) => {
    const api = running();
    expect(get(api, element)).toEqual(['', '404']);
    expect(set(api, element, value)).toEqual(['true', OK]);
    expect(get(api, element)).toEqual(['', '404']);
  });
});

describe('cmi.core.lesson_location and the long strings', () => {
  it('returns exactly what was set', () => {
    const api = running();
    expect(set(api, 'cmi.core.lesson_location', 'chapter 3, page 12')).toEqual(['true', OK]);
    expect(get(api, 'cmi.core.lesson_location')).toEqual(['chapter 3, page 12', OK]);
  });

  it('can be cleared with an empty string', () => {
    const api = running();
    set(api, 'cmi.core.lesson_location', 'x');
    expect(set(api, 'cmi.core.lesson_location', '')).toEqual(['true', OK]);
    expect(api.LMSGetValue('cmi.core.lesson_location')).toBe('');
  });

  it.each([
    ['cmi.core.lesson_location', 255],
    ['cmi.student_preference.language', 255],
    ['cmi.suspend_data', 4096],
    ['cmi.comments', 4096],
  ])('%s accepts %i characters and refuses one more with 405', (element, limit) => {
    const api = running();
    expect(set(api, element, 'x'.repeat(limit))).toEqual(['true', OK]);
    expect(set(api, element, 'y'.repeat(limit + 1))).toEqual(['false', '405']);
    expect(api.LMSGetValue(element)).toBe('x'.repeat(limit));
  });

  it('keeps suspend data byte for byte, including quotes, new lines and non-ASCII text', () => {
    const api = running();
    const data = '{"p":[1,2,3],"n":"Zoë"}\n\t<a href=\'x\'>&amp;</a> ✓';
    expect(set(api, 'cmi.suspend_data', data)).toEqual(['true', OK]);
    expect(api.LMSGetValue('cmi.suspend_data')).toBe(data);
  });

  it('turns a number from untyped content into its string form', () => {
    const api = running() as unknown as {
      LMSSetValue(element: string, value: unknown): string;
      LMSGetValue(element: string): string;
    };
    expect(api.LMSSetValue('cmi.core.score.raw', 85)).toBe('true');
    expect(api.LMSGetValue('cmi.core.score.raw')).toBe('85');
    expect(api.LMSSetValue('cmi.core.score.raw', null)).toBe('false');
    expect(api.LMSSetValue('cmi.core.score.raw', undefined)).toBe('false');
    expect(api.LMSGetValue('cmi.core.score.raw')).toBe('85');
  });
});

describe('cmi.comments (RTE 3.4.4: "The comments should be concatenated together")', () => {
  it('appends each value to what is already there', () => {
    const api = running();
    expect(set(api, 'cmi.comments', 'Slide 4 has a typo. ')).toEqual(['true', OK]);
    expect(set(api, 'cmi.comments', 'The quiz was fair.')).toEqual(['true', OK]);
    expect(get(api, 'cmi.comments')).toEqual(['Slide 4 has a typo. The quiz was fair.', OK]);
  });

  it('adds nothing for an empty string', () => {
    const api = running();
    set(api, 'cmi.comments', 'kept');
    expect(set(api, 'cmi.comments', '')).toEqual(['true', OK]);
    expect(api.LMSGetValue('cmi.comments')).toBe('kept');
  });

  it('refuses with 405 a value that would take the total past 4096 characters', () => {
    const api = running();
    set(api, 'cmi.comments', 'a'.repeat(4000));
    expect(set(api, 'cmi.comments', 'b'.repeat(97))).toEqual(['false', '405']);
    expect(set(api, 'cmi.comments', 'c'.repeat(96))).toEqual(['true', OK]);
    expect(api.LMSGetValue('cmi.comments')).toBe('a'.repeat(4000) + 'c'.repeat(96));
  });
});

describe('cmi.core.lesson_status (CMIVocabulary Status)', () => {
  it.each(['passed', 'completed', 'failed', 'incomplete', 'browsed'])('accepts %s', (status) => {
    const api = running();
    expect(set(api, 'cmi.core.lesson_status', status)).toEqual(['true', OK]);
    expect(get(api, 'cmi.core.lesson_status')).toEqual([status, OK]);
  });

  it.each([
    'Not Attempted',
    'Passed',
    'COMPLETED',
    'complete',
    'p',
    '',
    ' passed',
    'passed ',
    'unknown',
  ])('refuses %j with 405: vocabularies are exact and case sensitive', (status) => {
    const api = running();
    expect(set(api, 'cmi.core.lesson_status', status)).toEqual(['false', '405']);
    expect(api.LMSGetValue('cmi.core.lesson_status')).toBe('not attempted');
  });

  it('refuses "not attempted" from the content with 405: only the LMS sets it', () => {
    const api = running();
    set(api, 'cmi.core.lesson_status', 'incomplete');
    expect(set(api, 'cmi.core.lesson_status', 'not attempted')).toEqual(['false', '405']);
    expect(api.LMSGetValue('cmi.core.lesson_status')).toBe('incomplete');
  });
});

describe('cmi.core.exit (CMIVocabulary Exit)', () => {
  it.each(['time-out', 'suspend', 'logout', ''])('accepts %j', (value) => {
    expect(set(running(), 'cmi.core.exit', value)).toEqual(['true', OK]);
  });

  it.each(['Suspend', 'timeout', 'time out', 'normal', 'exit', ' '])(
    'refuses %j with 405',
    (value) => {
      expect(set(running(), 'cmi.core.exit', value)).toEqual(['false', '405']);
    },
  );
});

describe('cmi.core.score (CMIDecimal or CMIBlank, 0 to 100)', () => {
  it.each(['raw', 'min', 'max'])('score.%s returns exactly the string that was set', (part) => {
    const api = running();
    const element = `cmi.core.score.${part}`;
    for (const value of ['0', '100', '85.7', '95', '100.0', '007', '.5']) {
      expect(set(api, element, value)).toEqual(['true', OK]);
      expect(get(api, element)).toEqual([value, OK]);
    }
  });

  it('can be blanked again', () => {
    const api = running();
    set(api, 'cmi.core.score.raw', '50');
    expect(set(api, 'cmi.core.score.raw', '')).toEqual(['true', OK]);
    expect(api.LMSGetValue('cmi.core.score.raw')).toBe('');
  });

  it.each(['eighty five', '100.01', '101', '-1', '-0.5', '1e2', '85%', ' 85', '85 ', '+85', 'NaN'])(
    'refuses %j with 405 and keeps the earlier value',
    (value) => {
      const api = running();
      set(api, 'cmi.core.score.raw', '42');
      expect(set(api, 'cmi.core.score.raw', value)).toEqual(['false', '405']);
      expect(api.LMSGetValue('cmi.core.score.raw')).toBe('42');
    },
  );

  it('does not require min to be below max: the content owns those values', () => {
    const api = running();
    expect(set(api, 'cmi.core.score.min', '80')).toEqual(['true', OK]);
    expect(set(api, 'cmi.core.score.max', '20')).toEqual(['true', OK]);
  });
});

describe('cmi.core.session_time (CMITimespan)', () => {
  it.each(['00:00:00', '0010:34:34.56', '05:15:00', '0000:12:30', '9999:59:59.99', '00:00:01.5'])(
    'accepts %s',
    (value) => {
      expect(set(running(), 'cmi.core.session_time', value)).toEqual(['true', OK]);
    },
  );

  it.each([
    '',
    '5:15:00',
    '00:5:00',
    '00:05',
    'PT5M',
    '10000:00:00',
    '00:00:00.123',
    '300',
    '00:00:00 ',
  ])('refuses %j with 405', (value) => {
    expect(set(running(), 'cmi.core.session_time', value)).toEqual(['false', '405']);
  });

  it('does not change total_time while the session is running', () => {
    const api = running();
    set(api, 'cmi.core.session_time', '01:00:00');
    expect(api.LMSGetValue('cmi.core.total_time')).toBe('0000:00:00.00');
  });
});

describe('cmi.student_preference (CMISInteger ranges, RTE 3.4.4)', () => {
  it.each([
    ['audio', ['-1', '0', '1', '100'], ['-2', '101', '1.5', '', 'loud', '+5']],
    ['speed', ['-100', '0', '100', '-50'], ['-101', '101', '0.5', '', 'fast']],
    ['text', ['-1', '0', '1'], ['-2', '2', '', 'on', '1.0']],
  ])('%s accepts its range and refuses the rest with 405', (name, good, bad) => {
    const element = `cmi.student_preference.${name}`;
    const api = running();
    for (const value of good) {
      expect(set(api, element, value)).toEqual(['true', OK]);
      expect(api.LMSGetValue(element)).toBe(value);
    }
    for (const value of bad) {
      expect(set(api, element, value)).toEqual(['false', '405']);
    }
    expect(api.LMSGetValue(element)).toBe(good[good.length - 1]);
  });

  it('language takes free text', () => {
    const api = running();
    expect(set(api, 'cmi.student_preference.language', 'en-GB, then French')).toEqual(['true', OK]);
    expect(api.LMSGetValue('cmi.student_preference.language')).toBe('en-GB, then French');
  });
});
