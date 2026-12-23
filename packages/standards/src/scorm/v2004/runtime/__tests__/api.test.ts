import { describe, expect, it, vi } from 'vitest';
import { createScorm2004Api } from '../api.js';
import { type Scorm2004Api, type Scorm2004ApiOptions } from '../types.js';

const SETTINGS = { learnerId: 'learner-1', learnerName: 'Sam Sample' };
const LOCATION = 'cmi.location';

function api(options: Partial<Scorm2004ApiOptions> = {}): Scorm2004Api {
  return createScorm2004Api({ settings: SETTINGS, ...options });
}

function running(options: Partial<Scorm2004ApiOptions> = {}): Scorm2004Api {
  const created = api(options);
  created.Initialize('');
  return created;
}

function terminated(): Scorm2004Api {
  const created = running();
  created.Terminate('');
  return created;
}

describe('Initialize (RTE 3.1.3.1)', () => {
  it('starts the session', () => {
    const lms = api();
    expect(lms.phase()).toBe('not-initialized');
    expect(lms.Initialize('')).toBe('true');
    expect(lms.GetLastError()).toBe('0');
    expect(lms.phase()).toBe('running');
  });

  it('refuses a parameter that is not an empty string with 201', () => {
    const lms = api();
    expect(lms.Initialize('start')).toBe('false');
    expect(lms.GetLastError()).toBe('201');
    expect(lms.phase()).toBe('not-initialized');
  });

  it('refuses a second call with 103 and keeps the session running', () => {
    const lms = running();
    expect(lms.Initialize('')).toBe('false');
    expect(lms.GetLastError()).toBe('103');
    expect(lms.phase()).toBe('running');
  });

  it('refuses a call after Terminate with 104', () => {
    const lms = terminated();
    expect(lms.Initialize('')).toBe('false');
    expect(lms.GetLastError()).toBe('104');
    expect(lms.phase()).toBe('terminated');
  });
});

describe('Terminate (RTE 3.1.3.2)', () => {
  it('ends the session', () => {
    const lms = running();
    expect(lms.Terminate('')).toBe('true');
    expect(lms.GetLastError()).toBe('0');
    expect(lms.phase()).toBe('terminated');
  });

  it('refuses a parameter that is not an empty string with 201', () => {
    const lms = running();
    expect(lms.Terminate('now')).toBe('false');
    expect(lms.GetLastError()).toBe('201');
    expect(lms.phase()).toBe('running');
  });

  it('refuses a call before Initialize with 112', () => {
    const lms = api();
    expect(lms.Terminate('')).toBe('false');
    expect(lms.GetLastError()).toBe('112');
  });

  it('refuses a second call with 113', () => {
    const lms = terminated();
    expect(lms.Terminate('')).toBe('false');
    expect(lms.GetLastError()).toBe('113');
  });
});

describe('GetValue, SetValue and Commit outside a running session', () => {
  it('GetValue gives an empty string and 122 before Initialize', () => {
    const lms = api();
    expect(lms.GetValue('cmi.learner_id')).toBe('');
    expect(lms.GetLastError()).toBe('122');
  });

  it('GetValue gives an empty string and 123 after Terminate', () => {
    const lms = terminated();
    expect(lms.GetValue('cmi.learner_id')).toBe('');
    expect(lms.GetLastError()).toBe('123');
  });

  it('SetValue is refused with 132 before Initialize', () => {
    const lms = api();
    expect(lms.SetValue(LOCATION, 'page-2')).toBe('false');
    expect(lms.GetLastError()).toBe('132');
  });

  it('SetValue is refused with 133 after Terminate', () => {
    const lms = terminated();
    expect(lms.SetValue(LOCATION, 'page-2')).toBe('false');
    expect(lms.GetLastError()).toBe('133');
  });

  it('Commit is refused with 142 before Initialize', () => {
    const lms = api();
    expect(lms.Commit('')).toBe('false');
    expect(lms.GetLastError()).toBe('142');
  });

  it('Commit is refused with 143 after Terminate', () => {
    const lms = terminated();
    expect(lms.Commit('')).toBe('false');
    expect(lms.GetLastError()).toBe('143');
  });

  it('Commit refuses a parameter that is not an empty string with 201', () => {
    const lms = running();
    expect(lms.Commit('all')).toBe('false');
    expect(lms.GetLastError()).toBe('201');
  });
});

describe('error reporting (RTE 3.1.5 and 3.1.7)', () => {
  it('sets the error code back to 0 after a call that works', () => {
    const lms = running();
    lms.GetValue('cmi.nothing');
    expect(lms.GetLastError()).toBe('401');
    expect(lms.GetValue('cmi.learner_id')).toBe('learner-1');
    expect(lms.GetLastError()).toBe('0');
    lms.SetValue('cmi.exit', 'sideways');
    expect(lms.GetLastError()).toBe('406');
    expect(lms.Commit('')).toBe('true');
    expect(lms.GetLastError()).toBe('0');
  });

  it('leaves the error code alone in the three support functions', () => {
    const lms = running();
    lms.GetValue('cmi.nothing');
    lms.GetErrorString('0');
    lms.GetDiagnostic('0');
    lms.GetLastError();
    expect(lms.GetLastError()).toBe('401');
  });

  const CODES = [
    '0',
    '101',
    '102',
    '103',
    '104',
    '111',
    '112',
    '113',
    '122',
    '123',
    '132',
    '133',
    '142',
    '143',
    '201',
    '301',
    '351',
    '391',
    '401',
    '402',
    '403',
    '404',
    '405',
    '406',
    '407',
    '408',
  ];

  it.each(CODES)('describes error code %s in at most 255 characters', (code) => {
    const text = api().GetErrorString(code);
    expect(text.length).toBeGreaterThan(0);
    expect(text.length).toBeLessThanOrEqual(255);
  });

  it.each(['', '999', '-1', 'abc', '0.0', ' 0'])(
    'gives an empty string for the unknown code "%s"',
    (code) => {
      expect(api().GetErrorString(code)).toBe('');
    },
  );

  it('explains the last error in GetDiagnostic, for an empty code or the code itself', () => {
    const lms = running();
    lms.SetValue('cmi.exit', 'sideways');
    expect(lms.GetDiagnostic('')).toContain('cmi.exit');
    expect(lms.GetDiagnostic('406')).toContain('cmi.exit');
    expect(lms.GetDiagnostic('401')).toBe(lms.GetErrorString('401'));
  });

  it('keeps GetDiagnostic within 255 characters whatever content sends', () => {
    const lms = running();
    lms.GetValue(`cmi.${'x'.repeat(5000)}`);
    expect(lms.GetLastError()).toBe('401');
    expect(lms.GetDiagnostic('').length).toBeLessThanOrEqual(255);
  });

  it('keeps GetDiagnostic within 255 characters whatever reason the host gives', () => {
    const lms = running({
      onCommit: () => {
        throw new Error('down '.repeat(200));
      },
    });
    expect(lms.Commit('')).toBe('false');
    expect(lms.GetDiagnostic('')).toHaveLength(255);
  });

  it('gives an empty diagnostic for a code it does not know', () => {
    expect(running().GetDiagnostic('999')).toBe('');
  });

  it('gives the plain error text when there is nothing more to say', () => {
    const lms = running();
    expect(lms.GetDiagnostic('')).toBe(lms.GetErrorString('0'));
  });
});

describe('calls from content, which is not type checked', () => {
  it('turns every argument into a string', () => {
    const lms = api();
    expect(lms.Initialize(undefined as never)).toBe('false');
    expect(lms.GetLastError()).toBe('201');
    lms.Initialize('');
    expect(lms.SetValue(LOCATION, 5 as never)).toBe('true');
    expect(lms.GetValue(LOCATION)).toBe('5');
    expect(lms.GetErrorString(401 as never)).not.toBe('');
  });

  it('works when the functions are taken off the object', () => {
    const { Initialize, SetValue, GetValue, GetLastError, Terminate } = api();
    expect(Initialize('')).toBe('true');
    expect(SetValue(LOCATION, 'page-3')).toBe('true');
    expect(GetValue(LOCATION)).toBe('page-3');
    expect(Terminate('')).toBe('true');
    expect(GetLastError()).toBe('0');
  });
});

describe('storing the data (RTE 3.1.4.3)', () => {
  it('hands the state to onCommit on Commit, and on Terminate with terminated set', () => {
    const onCommit = vi.fn();
    const lms = running({ onCommit });
    lms.SetValue(LOCATION, 'page-2');
    expect(lms.Commit('')).toBe('true');
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0]?.[0]).toMatchObject({ location: 'page-2', terminated: false });
    expect(onCommit.mock.calls[0]?.[1]).toMatchObject({ terminated: false });
    lms.Terminate('');
    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(onCommit.mock.calls[1]?.[0]).toMatchObject({ location: 'page-2', terminated: true });
    expect(onCommit.mock.calls[1]?.[1]).toMatchObject({ terminated: true });
  });

  it('reports 391 when a Commit cannot be stored, and lets content try again', () => {
    let fail = true;
    const lms = running({
      onCommit: () => {
        if (fail) {
          throw new Error('the store is down');
        }
      },
    });
    expect(lms.Commit('')).toBe('false');
    expect(lms.GetLastError()).toBe('391');
    expect(lms.GetDiagnostic('')).toContain('the store is down');
    fail = false;
    expect(lms.Commit('')).toBe('true');
  });

  it('reports 391 when Terminate cannot store (REQ_5.2.1.1), and keeps the session running', () => {
    let fail = true;
    const stored: boolean[] = [];
    const lms = running({
      onCommit: (state) => {
        if (fail) {
          throw new Error('the store is down');
        }
        stored.push(state.terminated);
      },
    });
    lms.SetValue('cmi.session_time', 'PT1M');
    expect(lms.Terminate('')).toBe('false');
    expect(lms.GetLastError()).toBe('391');
    expect(lms.phase()).toBe('running');
    expect(lms.snapshot().terminated).toBe(false);
    fail = false;
    expect(lms.Terminate('')).toBe('true');
    expect(stored).toEqual([true]);
    expect(lms.snapshot().totalTime).toBe('PT1M');
  });

  it('hands out copies, so the caller cannot change the session by accident', () => {
    const seen: { location: string | null }[] = [];
    const lms = running({ onCommit: (state) => seen.push(state) });
    lms.SetValue(LOCATION, 'page-2');
    lms.Commit('');
    expect(seen).toHaveLength(1);
    for (const state of seen) {
      state.location = 'changed';
    }
    expect(lms.GetValue(LOCATION)).toBe('page-2');
    expect(lms.snapshot().location).toBe('page-2');
  });

  it('gives the last stored state as the snapshot', () => {
    const lms = running();
    lms.SetValue(LOCATION, 'page-2');
    expect(lms.snapshot().location).toBeNull();
    lms.Commit('');
    lms.SetValue(LOCATION, 'page-3');
    expect(lms.snapshot().location).toBe('page-2');
  });
});
