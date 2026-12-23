import { describe, expect, it } from 'vitest';
import { createScorm12Api } from '../api.js';
import { type Scorm12Api } from '../types.js';

const SETTINGS = { learnerId: 'learner-1', learnerName: 'Rivera, Sam' };

function fresh(): Scorm12Api {
  return createScorm12Api({ settings: SETTINGS });
}

function running(): Scorm12Api {
  const api = fresh();
  api.LMSInitialize('');
  return api;
}

function finished(): Scorm12Api {
  const api = running();
  api.LMSFinish('');
  return api;
}

describe('before LMSInitialize (RTE 3.3.2.2)', () => {
  it('starts not initialized with no error', () => {
    const api = fresh();
    expect(api.phase()).toBe('not-initialized');
    expect(api.LMSGetLastError()).toBe('0');
  });

  it('LMSInitialize("") returns "true" and starts the session', () => {
    const api = fresh();
    expect(api.LMSInitialize('')).toBe('true');
    expect(api.LMSGetLastError()).toBe('0');
    expect(api.phase()).toBe('running');
  });

  it('LMSGetValue returns "" and sets 301', () => {
    const api = fresh();
    expect(api.LMSGetValue('cmi.core.student_id')).toBe('');
    expect(api.LMSGetLastError()).toBe('301');
  });

  it('LMSSetValue returns "false", sets 301 and stores nothing', () => {
    const api = fresh();
    expect(api.LMSSetValue('cmi.core.lesson_location', 'page-2')).toBe('false');
    expect(api.LMSGetLastError()).toBe('301');
    api.LMSInitialize('');
    expect(api.LMSGetValue('cmi.core.lesson_location')).toBe('');
  });

  it('LMSCommit returns "false" and sets 301', () => {
    const api = fresh();
    expect(api.LMSCommit('')).toBe('false');
    expect(api.LMSGetLastError()).toBe('301');
  });

  it('LMSFinish returns "false", sets 301 and does not end anything', () => {
    const api = fresh();
    expect(api.LMSFinish('')).toBe('false');
    expect(api.LMSGetLastError()).toBe('301');
    expect(api.phase()).toBe('not-initialized');
    expect(api.LMSInitialize('')).toBe('true');
  });

  it('the error functions work', () => {
    const api = fresh();
    expect(api.LMSGetErrorString('301')).toBe('Not initialized');
    expect(api.LMSGetDiagnostic('301')).not.toBe('');
  });
});

describe('while running', () => {
  it('a second LMSInitialize returns "false" with 101 and the session stays usable', () => {
    const api = running();
    api.LMSSetValue('cmi.core.lesson_location', 'page-2');
    expect(api.LMSInitialize('')).toBe('false');
    expect(api.LMSGetLastError()).toBe('101');
    expect(api.phase()).toBe('running');
    expect(api.LMSGetValue('cmi.core.lesson_location')).toBe('page-2');
  });

  it('LMSCommit("") returns "true"', () => {
    const api = running();
    expect(api.LMSCommit('')).toBe('true');
    expect(api.LMSGetLastError()).toBe('0');
  });

  it('LMSFinish("") returns "true" and ends the session', () => {
    const api = running();
    expect(api.LMSFinish('')).toBe('true');
    expect(api.LMSGetLastError()).toBe('0');
    expect(api.phase()).toBe('finished');
  });
});

describe('after LMSFinish', () => {
  it('LMSGetValue returns "" and sets 301', () => {
    const api = finished();
    expect(api.LMSGetValue('cmi.core.student_id')).toBe('');
    expect(api.LMSGetLastError()).toBe('301');
  });

  it('LMSSetValue returns "false" and sets 301', () => {
    const api = finished();
    expect(api.LMSSetValue('cmi.core.lesson_location', 'x')).toBe('false');
    expect(api.LMSGetLastError()).toBe('301');
  });

  it('LMSCommit returns "false" and sets 301', () => {
    const api = finished();
    expect(api.LMSCommit('')).toBe('false');
    expect(api.LMSGetLastError()).toBe('301');
  });

  it('a second LMSFinish returns "false" and sets 301', () => {
    const api = finished();
    expect(api.LMSFinish('')).toBe('false');
    expect(api.LMSGetLastError()).toBe('301');
    expect(api.phase()).toBe('finished');
  });

  it('LMSInitialize returns "false" with 101: a finished session cannot be reopened', () => {
    const api = finished();
    expect(api.LMSInitialize('')).toBe('false');
    expect(api.LMSGetLastError()).toBe('101');
    expect(api.phase()).toBe('finished');
  });

  it('the error functions still work', () => {
    const api = finished();
    api.LMSCommit('');
    expect(api.LMSGetLastError()).toBe('301');
    expect(api.LMSGetErrorString('301')).toBe('Not initialized');
  });
});

describe('the empty string argument rule (RTE 3.3.2.1, error 201)', () => {
  it.each(['init', ' ', 'true', '0', 'null', 'undefined'])(
    'LMSInitialize(%j) returns "false" with 201 and does not start',
    (parameter) => {
      const api = fresh();
      expect(api.LMSInitialize(parameter)).toBe('false');
      expect(api.LMSGetLastError()).toBe('201');
      expect(api.phase()).toBe('not-initialized');
    },
  );

  it('LMSCommit("x") returns "false" with 201 and commits nothing', () => {
    const commits: unknown[] = [];
    const api = createScorm12Api({ settings: SETTINGS, onCommit: (state) => commits.push(state) });
    api.LMSInitialize('');
    expect(api.LMSCommit('x')).toBe('false');
    expect(api.LMSGetLastError()).toBe('201');
    expect(commits).toEqual([]);
  });

  it('LMSFinish("x") returns "false" with 201 and the session keeps running', () => {
    const api = running();
    expect(api.LMSFinish('x')).toBe('false');
    expect(api.LMSGetLastError()).toBe('201');
    expect(api.phase()).toBe('running');
    expect(api.LMSFinish('')).toBe('true');
  });

  it('reports the bad argument rather than the state when both are wrong', () => {
    const api = fresh();
    expect(api.LMSFinish('x')).toBe('false');
    expect(api.LMSGetLastError()).toBe('201');
    expect(api.LMSCommit('x')).toBe('false');
    expect(api.LMSGetLastError()).toBe('201');
  });

  it('treats a missing or non-string argument from untyped content as not empty', () => {
    const api = fresh() as unknown as Record<string, (...args: unknown[]) => string>;
    expect(api.LMSInitialize?.()).toBe('false');
    expect(api.LMSGetLastError?.()).toBe('201');
    expect(api.LMSInitialize?.(null)).toBe('false');
    expect(api.LMSInitialize?.(0)).toBe('false');
    expect(api.LMSInitialize?.('')).toBe('true');
  });
});

describe('the last error (RTE 3.3.2.1 LMSGetLastError, 3.3.4)', () => {
  it('is reset by every call except the three error functions', () => {
    const api = running();
    api.LMSGetValue('cmi.core.exit');
    expect(api.LMSGetLastError()).toBe('404');
    expect(api.LMSGetLastError()).toBe('404');
    api.LMSGetErrorString('403');
    api.LMSGetDiagnostic('');
    api.LMSGetDiagnostic('201');
    expect(api.LMSGetLastError()).toBe('404');
    api.LMSGetValue('cmi.core.student_id');
    expect(api.LMSGetLastError()).toBe('0');
  });

  it.each([
    ['LMSSetValue', (api: Scorm12Api) => api.LMSSetValue('cmi.core.lesson_location', 'a')],
    ['LMSCommit', (api: Scorm12Api) => api.LMSCommit('')],
    ['LMSFinish', (api: Scorm12Api) => api.LMSFinish('')],
  ])('a successful %s clears an earlier error', (_name, call) => {
    const api = running();
    api.LMSSetValue('cmi.core.student_id', 'x');
    expect(api.LMSGetLastError()).toBe('403');
    call(api);
    expect(api.LMSGetLastError()).toBe('0');
  });

  it('always returns a string', () => {
    expect(typeof fresh().LMSGetLastError()).toBe('string');
  });
});

describe('LMSGetErrorString (RTE 3.3.2.1)', () => {
  it.each([
    ['0', 'No error'],
    ['101', 'General exception'],
    ['201', 'Invalid argument error'],
    ['202', 'Element cannot have children'],
    ['203', 'Element not an array - cannot have count'],
    ['301', 'Not initialized'],
    ['401', 'Not implemented error'],
    ['402', 'Invalid set value, element is a keyword'],
    ['403', 'Element is read only'],
    ['404', 'Element is write only'],
    ['405', 'Incorrect Data Type'],
  ])('describes %s as %j', (code, text) => {
    expect(fresh().LMSGetErrorString(code)).toBe(text);
  });

  it.each(['', '999', '204', 'abc', '0.0', ' 0'])('returns "" for the unknown code %j', (code) => {
    expect(fresh().LMSGetErrorString(code)).toBe('');
  });

  it('accepts a number from untyped content', () => {
    const api = fresh() as unknown as { LMSGetErrorString(code: unknown): string };
    expect(api.LMSGetErrorString(403)).toBe('Element is read only');
  });
});

describe('LMSGetDiagnostic (RTE 3.3.2.1)', () => {
  it('describes the last error when given ""', () => {
    const api = running();
    api.LMSSetValue('cmi.core.score.raw', 'eighty five');
    expect(api.LMSGetDiagnostic('')).toContain('cmi.core.score.raw');
  });

  it('returns "" for "" when the last call succeeded', () => {
    const api = running();
    expect(api.LMSGetDiagnostic('')).toBe('');
  });

  it('describes a given code, falling back to its error string', () => {
    const api = running();
    expect(api.LMSGetDiagnostic('403')).toBe('Element is read only');
    api.LMSSetValue('cmi.core.student_id', 'x');
    expect(api.LMSGetDiagnostic('403')).toContain('cmi.core.student_id');
  });

  it('returns "" for an unknown code', () => {
    expect(fresh().LMSGetDiagnostic('999')).toBe('');
  });
});

describe('the API object', () => {
  it('works when a function is detached from it, as some content does', () => {
    const { LMSInitialize, LMSGetValue, LMSGetLastError } = fresh();
    expect(LMSInitialize('')).toBe('true');
    expect(LMSGetValue('cmi.core.student_name')).toBe('Rivera, Sam');
    expect(LMSGetLastError()).toBe('0');
  });

  it('keeps two sessions apart', () => {
    const first = running();
    const second = running();
    first.LMSSetValue('cmi.core.lesson_location', 'first');
    expect(second.LMSGetValue('cmi.core.lesson_location')).toBe('');
  });
});

describe('launch settings', () => {
  it.each([-1, 100.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'refuses a mastery score of %s',
    (masteryScore) => {
      expect(() => createScorm12Api({ settings: { ...SETTINGS, masteryScore } })).toThrow(
        /mastery/i,
      );
    },
  );

  it('refuses a max time allowed that is not a CMITimespan', () => {
    expect(() => createScorm12Api({ settings: { ...SETTINGS, maxTimeAllowed: 'PT1H' } })).toThrow(
      /time/i,
    );
  });

  it('accepts the edges', () => {
    expect(() =>
      createScorm12Api({
        settings: { ...SETTINGS, masteryScore: 0, maxTimeAllowed: '9999:59:59.99' },
      }),
    ).not.toThrow();
    expect(() =>
      createScorm12Api({ settings: { ...SETTINGS, masteryScore: 100, maxTimeAllowed: null } }),
    ).not.toThrow();
  });
});
