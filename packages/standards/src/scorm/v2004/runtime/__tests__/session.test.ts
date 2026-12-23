import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScorm2004Api } from '../api.js';
import {
  type Scorm2004Api,
  type Scorm2004ApiOptions,
  type Scorm2004AttemptState,
} from '../types.js';

const SETTINGS = { learnerId: 'learner-1', learnerName: 'Sam Sample' };
// A clock that stands still, so that a test is not timed by how fast it runs.
const STILL = (): number => 0;

function running(options: Partial<Scorm2004ApiOptions> = {}): Scorm2004Api {
  const lms = createScorm2004Api({ settings: SETTINGS, now: STILL, ...options });
  lms.Initialize('');
  return lms;
}

/** Runs one session and gives back what it stored last. */
function session(
  stored: Scorm2004AttemptState | null,
  act: (lms: Scorm2004Api) => void,
  finish: 'Terminate' | 'Commit' = 'Terminate',
): Scorm2004AttemptState {
  const lms = running({ stored });
  act(lms);
  lms[finish]('');
  return lms.snapshot();
}

describe('resuming an attempt (RTE 4.2.7, 4.2.8 and 4.2.23)', () => {
  const suspended = session(null, (lms) => {
    lms.SetValue('cmi.location', 'page-4');
    lms.SetValue('cmi.suspend_data', '{"page":4}');
    lms.SetValue('cmi.completion_status', 'incomplete');
    lms.SetValue('cmi.objectives.0.id', 'objective-1');
    lms.SetValue('cmi.session_time', 'PT10M');
    lms.SetValue('cmi.exit', 'suspend');
  });

  it('marks the stored state as terminated and suspended', () => {
    expect(suspended).toMatchObject({ terminated: true, exit: 'suspend', totalTime: 'PT10M' });
  });

  it('gives the data back with entry "resume" after an exit with suspend', () => {
    const lms = running({ stored: suspended });
    expect(lms.GetValue('cmi.entry')).toBe('resume');
    expect(lms.GetValue('cmi.location')).toBe('page-4');
    expect(lms.GetValue('cmi.suspend_data')).toBe('{"page":4}');
    expect(lms.GetValue('cmi.completion_status')).toBe('incomplete');
    expect(lms.GetValue('cmi.objectives.0.id')).toBe('objective-1');
    expect(lms.GetValue('cmi.total_time')).toBe('PT10M');
  });

  it('resumes an attempt the SCO left with Suspend All and no cmi.exit (RTE 4.2.7, 4.2.8)', () => {
    const stored = session(null, (lms) => {
      lms.SetValue('cmi.location', 'p5');
      lms.SetValue('adl.nav.request', 'suspendAll');
    });
    const lms = running({ stored });
    expect(lms.GetValue('cmi.entry')).toBe('resume');
    expect(lms.GetValue('cmi.location')).toBe('p5');
    expect(lms.GetValue('adl.nav.request')).toBe('_none_');
  });

  it('does not carry the exit of one session into the next', () => {
    const lms = running({ stored: suspended });
    lms.Commit('');
    expect(lms.snapshot()).toMatchObject({ exit: '', terminated: false });
  });

  it('does not change the stored state it was given', () => {
    const before = JSON.stringify(suspended);
    session(suspended, (lms) => lms.SetValue('cmi.location', 'page-9'));
    expect(JSON.stringify(suspended)).toBe(before);
  });

  it.each(['normal', 'time-out', 'logout', ''])(
    'starts a new attempt with new data after an exit with "%s"',
    (exit) => {
      const ended = session(null, (lms) => {
        lms.SetValue('cmi.location', 'page-4');
        lms.SetValue('cmi.suspend_data', '{"page":4}');
        lms.SetValue('cmi.session_time', 'PT10M');
        lms.SetValue('cmi.exit', exit);
      });
      const lms = running({ stored: ended, settings: { ...SETTINGS, objectiveIds: ['main'] } });
      expect(lms.GetValue('cmi.entry')).toBe('ab-initio');
      expect(lms.GetValue('cmi.location')).toBe('');
      expect(lms.GetLastError()).toBe('403');
      expect(lms.GetValue('cmi.suspend_data')).toBe('');
      expect(lms.GetValue('cmi.total_time')).toBe('PT0S');
      expect(lms.GetValue('cmi.objectives._count')).toBe('1');
    },
  );

  it('keeps the data, with an empty entry, when the last session never called Terminate', () => {
    const unfinished = session(
      null,
      (lms) => {
        lms.SetValue('cmi.location', 'page-4');
        lms.SetValue('cmi.session_time', 'PT3M');
      },
      'Commit',
    );
    expect(unfinished).toMatchObject({ terminated: false, sessionTime: 'PT3M' });
    const lms = running({ stored: unfinished });
    expect(lms.GetValue('cmi.entry')).toBe('');
    expect(lms.GetValue('cmi.location')).toBe('page-4');
    expect(lms.GetValue('cmi.total_time')).toBe('PT3M');
  });

  it('resumes when a session set exit to suspend and never called Terminate', () => {
    const unfinished = session(null, (lms) => lms.SetValue('cmi.exit', 'suspend'), 'Commit');
    expect(running({ stored: unfinished }).GetValue('cmi.entry')).toBe('resume');
  });
});

describe('session time and total time (RTE 4.2.21 and 4.2.25, REQ_76)', () => {
  it('adds the last session time to the total on Terminate, once', () => {
    const lms = running();
    lms.SetValue('cmi.session_time', 'PT1M');
    lms.SetValue('cmi.session_time', 'PT2M');
    expect(lms.GetValue('cmi.total_time')).toBe('PT0S');
    lms.Commit('');
    expect(lms.snapshot().totalTime).toBe('PT0S');
    lms.Terminate('');
    expect(lms.snapshot()).toMatchObject({ totalTime: 'PT2M', sessionTime: null });
  });

  it('accumulates over sessions', () => {
    const first = session(null, (lms) => {
      lms.SetValue('cmi.session_time', 'PT59M30.5S');
      lms.SetValue('cmi.exit', 'suspend');
    });
    const second = session(first, (lms) => {
      lms.SetValue('cmi.session_time', 'PT29.5S');
      lms.SetValue('cmi.exit', 'suspend');
    });
    expect(second.totalTime).toBe('PT1H');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('adds nothing when the SCO reports no time and the session took no time', () => {
    expect(session(null, () => undefined).totalTime).toBe('PT0S');
  });

  // REQ_76.3: the LMS keeps track of session time from the time it launches the SCO.
  it('times a session with the system clock when the host gives none', () => {
    const times = [1000, 46_000];
    vi.spyOn(Date, 'now').mockImplementation(() => times.shift() ?? 0);
    const lms = createScorm2004Api({ settings: SETTINGS });
    lms.Initialize('');
    lms.Terminate('');
    expect(lms.snapshot().totalTime).toBe('PT45S');
  });

  it('times the session from launch, when the API is made, not from Initialize (REQ_76.3)', () => {
    let time = 0;
    const lms = createScorm2004Api({ settings: SETTINGS, now: () => time });
    time = 60_000;
    lms.Initialize('');
    time = 90_000;
    lms.Terminate('');
    expect(lms.snapshot().totalTime).toBe('PT1M30S');
  });

  it('times the session itself when the SCO reports no time and a clock is given', () => {
    const times = [1000, 91_000];
    const lms = running({ now: () => times.shift() ?? 0 });
    lms.Terminate('');
    expect(lms.snapshot().totalTime).toBe('PT1M30S');
  });

  it('prefers the time the SCO reports to its own clock', () => {
    const times = [1000, 91_000];
    const lms = running({ now: () => times.shift() ?? 0 });
    lms.SetValue('cmi.session_time', 'PT5S');
    lms.Terminate('');
    expect(lms.snapshot().totalTime).toBe('PT5S');
  });

  it.each([
    ['runs backwards', [91_000, 1000]],
    ['is not a number', [Number.NaN, Number.NaN]],
    ['is infinite', [0, Number.POSITIVE_INFINITY]],
  ])('adds nothing when the clock %s', (_why, readings) => {
    const times = [...readings];
    const lms = running({ now: () => times.shift() ?? 0 });
    expect(lms.Terminate('')).toBe('true');
    expect(lms.snapshot().totalTime).toBe('PT0S');
  });

  it('does not time the session with a clock that gives something other than a number', () => {
    const lms = running({ now: () => 5n as unknown as number });
    expect(lms.Terminate('')).toBe('true');
    expect(lms.snapshot().totalTime).toBe('PT0S');
  });

  it('never lets a clock that throws reach content', () => {
    let calls = 0;
    const lms = running({
      now: () => {
        calls += 1;
        throw new Error('no clock');
      },
    });
    expect(lms.phase()).toBe('running');
    expect(lms.Terminate('')).toBe('true');
    expect(calls).toBe(2);
    expect(lms.snapshot().totalTime).toBe('PT0S');
  });

  it('adds nothing when the clock fails only at the end', () => {
    const readings = [1000];
    const lms = running({
      now: () => {
        const reading = readings.shift();
        if (reading === undefined) {
          throw new Error('no clock');
        }
        return reading;
      },
    });
    expect(lms.Terminate('')).toBe('true');
    expect(lms.snapshot().totalTime).toBe('PT0S');
  });

  it('does not time a session that never started', () => {
    const lms = createScorm2004Api({ settings: SETTINGS, now: () => 5000 });
    expect(lms.Terminate('')).toBe('false');
    expect(lms.snapshot().totalTime).toBe('PT0S');
  });
});
