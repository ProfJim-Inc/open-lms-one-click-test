import { describe, expect, it } from 'vitest';
import { createScorm12Api } from '../api.js';
import {
  type Scorm12Api,
  type Scorm12AttemptState,
  type Scorm12CommitInfo,
  type Scorm12LaunchSettings,
} from '../types.js';

const SETTINGS: Scorm12LaunchSettings = { learnerId: 'learner-1', learnerName: 'Rivera, Sam' };

const FIRST_LAUNCH: Scorm12AttemptState = {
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
};

interface Recorded {
  api: Scorm12Api;
  commits: Array<{ state: Scorm12AttemptState; info: Scorm12CommitInfo }>;
}

function launch(
  stored?: Scorm12AttemptState | null,
  settings: Partial<Scorm12LaunchSettings> = {},
): Recorded {
  const commits: Recorded['commits'] = [];
  const api = createScorm12Api({
    settings: { ...SETTINGS, ...settings },
    stored,
    onCommit: (state, info) => commits.push({ state, info }),
  });
  api.LMSInitialize('');
  return { api, commits };
}

/** Runs one session and returns what a later pull request would save. */
function session(
  stored: Scorm12AttemptState | null,
  act: (api: Scorm12Api) => void,
  settings: Partial<Scorm12LaunchSettings> = {},
): Scorm12AttemptState {
  const { api } = launch(stored, settings);
  act(api);
  api.LMSFinish('');
  return api.snapshot();
}

describe('snapshot', () => {
  it('is the first-launch state before anything is committed', () => {
    const api = createScorm12Api({ settings: SETTINGS });
    expect(api.snapshot()).toEqual(FIRST_LAUNCH);
    api.LMSInitialize('');
    api.LMSSetValue('cmi.core.lesson_location', 'page-2');
    expect(api.snapshot()).toEqual(FIRST_LAUNCH);
  });

  it('holds what was set once LMSCommit succeeds', () => {
    const { api } = launch();
    api.LMSSetValue('cmi.core.lesson_location', 'page-2');
    api.LMSSetValue('cmi.core.lesson_status', 'incomplete');
    api.LMSSetValue('cmi.core.score.raw', '40');
    api.LMSSetValue('cmi.core.score.min', '0');
    api.LMSSetValue('cmi.core.score.max', '100');
    api.LMSSetValue('cmi.suspend_data', 'state-blob');
    api.LMSSetValue('cmi.comments', 'Slide 4 has a typo');
    api.LMSSetValue('cmi.core.exit', 'suspend');
    api.LMSSetValue('cmi.core.session_time', '00:05:00');
    api.LMSSetValue('cmi.student_preference.audio', '50');
    api.LMSSetValue('cmi.objectives.0.id', 'obj-1');
    expect(api.LMSCommit('')).toBe('true');
    expect(api.snapshot()).toEqual({
      ...FIRST_LAUNCH,
      lessonLocation: 'page-2',
      lessonStatus: 'incomplete',
      score: { raw: '40', min: '0', max: '100' },
      sessionTime: '00:05:00',
      exit: 'suspend',
      suspendData: 'state-blob',
      comments: 'Slide 4 has a typo',
      objectives: [{ id: 'obj-1', score: { raw: '', min: '', max: '' }, status: '' }],
      preference: { audio: '50', language: '', speed: '0', text: '0' },
    });
  });

  it('does not move until the next commit', () => {
    const { api } = launch();
    api.LMSSetValue('cmi.core.lesson_location', 'one');
    api.LMSCommit('');
    api.LMSSetValue('cmi.core.lesson_location', 'two');
    expect(api.snapshot().lessonLocation).toBe('one');
    api.LMSCommit('');
    expect(api.snapshot().lessonLocation).toBe('two');
  });

  it('is plain JSON that survives a round trip unchanged', () => {
    const { api } = launch();
    api.LMSSetValue('cmi.interactions.0.id', 'q1');
    api.LMSSetValue('cmi.interactions.0.objectives.0.id', 'o1');
    api.LMSSetValue('cmi.suspend_data', '{"a":"\u2713"}');
    api.LMSCommit('');
    const snapshot = api.snapshot();
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('is a copy: changing it does not change the session or the next snapshot', () => {
    const { api } = launch();
    api.LMSSetValue('cmi.objectives.0.id', 'obj-1');
    api.LMSCommit('');
    const copy = api.snapshot();
    copy.lessonLocation = 'tampered';
    copy.objectives[0]!.id = 'tampered';
    copy.objectives.push({ id: 'extra', score: { raw: '', min: '', max: '' }, status: '' });
    expect(api.LMSGetValue('cmi.core.lesson_location')).toBe('');
    expect(api.LMSGetValue('cmi.objectives.0.id')).toBe('obj-1');
    expect(api.LMSGetValue('cmi.objectives._count')).toBe('1');
    expect(api.snapshot().objectives).toHaveLength(1);
  });

  it('does not share the stored state it was created from', () => {
    const stored: Scorm12AttemptState = {
      ...FIRST_LAUNCH,
      objectives: [{ id: 'obj-1', score: { raw: '', min: '', max: '' }, status: '' }],
    };
    const before = JSON.stringify(stored);
    const { api } = launch(stored);
    api.LMSSetValue('cmi.objectives.0.id', 'changed');
    api.LMSSetValue('cmi.core.lesson_location', 'changed');
    api.LMSFinish('');
    expect(JSON.stringify(stored)).toBe(before);
  });
});

describe('onCommit', () => {
  it('is called once for every successful LMSCommit with a copy of the state', () => {
    const { api, commits } = launch();
    api.LMSSetValue('cmi.core.lesson_location', 'one');
    api.LMSCommit('');
    api.LMSSetValue('cmi.core.lesson_location', 'two');
    api.LMSCommit('');
    expect(commits.map((c) => [c.state.lessonLocation, c.info.finished])).toEqual([
      ['one', false],
      ['two', false],
    ]);
    expect(commits[1]?.state).toEqual(api.snapshot());
    expect(commits[1]?.state).not.toBe(api.snapshot());
  });

  it('is called for LMSFinish with finished set', () => {
    const { api, commits } = launch();
    api.LMSSetValue('cmi.core.lesson_status', 'completed');
    api.LMSFinish('');
    expect(commits).toHaveLength(1);
    expect(commits[0]?.info).toEqual({ finished: true });
    expect(commits[0]?.state.lessonStatus).toBe('completed');
  });

  it('is not called for a refused commit or finish', () => {
    const commits: unknown[] = [];
    const api = createScorm12Api({ settings: SETTINGS, onCommit: (s) => commits.push(s) });
    api.LMSCommit('');
    api.LMSFinish('');
    api.LMSInitialize('');
    api.LMSCommit('now');
    api.LMSFinish('now');
    api.LMSFinish('');
    api.LMSCommit('');
    api.LMSFinish('');
    expect(commits).toHaveLength(1);
  });

  it('turns a storage failure into "false" with 101 instead of throwing into the content', () => {
    let broken = true;
    const stored: Scorm12AttemptState[] = [];
    const api = createScorm12Api({
      settings: SETTINGS,
      onCommit: (state) => {
        if (broken) {
          throw new Error('storage is down');
        }
        stored.push(state);
      },
    });
    api.LMSInitialize('');
    api.LMSSetValue('cmi.core.lesson_location', 'page-3');
    expect(api.LMSCommit('')).toBe('false');
    expect(api.LMSGetLastError()).toBe('101');
    expect(api.LMSGetDiagnostic('')).toContain('storage is down');
    expect(api.snapshot().lessonLocation).toBe('');
    expect(api.LMSGetValue('cmi.core.lesson_location')).toBe('page-3');

    expect(api.LMSFinish('')).toBe('false');
    expect(api.LMSGetLastError()).toBe('101');
    expect(api.phase()).toBe('running');
    expect(api.LMSGetValue('cmi.core.lesson_status')).toBe('not attempted');

    broken = false;
    expect(api.LMSFinish('')).toBe('true');
    expect(api.phase()).toBe('finished');
    expect(stored.map((state) => state.lessonLocation)).toEqual(['page-3']);
    expect(api.snapshot().lessonStatus).toBe('completed');
  });

  it('is optional', () => {
    const api = createScorm12Api({ settings: SETTINGS });
    api.LMSInitialize('');
    expect(api.LMSCommit('')).toBe('true');
    expect(api.LMSFinish('')).toBe('true');
  });
});

describe('LMSFinish', () => {
  it('adds the last session_time to total_time and clears it', () => {
    const { api } = launch();
    api.LMSSetValue('cmi.core.session_time', '00:10:00');
    api.LMSSetValue('cmi.core.session_time', '00:25:30.5');
    api.LMSFinish('');
    expect(api.snapshot()).toMatchObject({ totalTime: '0000:25:30.50', sessionTime: '' });
  });

  it('leaves total_time alone when no session_time was sent', () => {
    const { api } = launch();
    api.LMSFinish('');
    expect(api.snapshot().totalTime).toBe('0000:00:00.00');
  });

  it('turns a status still at "not attempted" into "completed" (RTE 3.4.4 cmi.core.lesson_status)', () => {
    const { api } = launch();
    api.LMSFinish('');
    expect(api.snapshot().lessonStatus).toBe('completed');
  });

  it('applies the mastery score to the recorded status', () => {
    const { api } = launch(null, { masteryScore: 80 });
    api.LMSSetValue('cmi.core.lesson_status', 'completed');
    api.LMSSetValue('cmi.core.score.raw', '79.9');
    api.LMSFinish('');
    expect(api.snapshot().lessonStatus).toBe('failed');
  });

  it('uses the launch settings as they were when the API was created', () => {
    const settings: Scorm12LaunchSettings = { ...SETTINGS, masteryScore: 80 };
    const api = createScorm12Api({ settings });
    api.LMSInitialize('');
    api.LMSSetValue('cmi.core.score.raw', '85');
    settings.masteryScore = 1000;
    settings.credit = 'no-credit';
    expect(api.LMSFinish('')).toBe('true');
    expect(api.snapshot().lessonStatus).toBe('passed');
  });

  it('adds new comments to the ones stored by an earlier launch', () => {
    const { api } = launch({ ...FIRST_LAUNCH, comments: 'Earlier. ' });
    api.LMSSetValue('cmi.comments', 'Later.');
    api.LMSFinish('');
    expect(api.snapshot().comments).toBe('Earlier. Later.');
  });

  it('commits values set after the last LMSCommit', () => {
    const { api } = launch();
    api.LMSCommit('');
    api.LMSSetValue('cmi.core.lesson_location', 'last-page');
    api.LMSFinish('');
    expect(api.snapshot().lessonLocation).toBe('last-page');
  });
});

describe('the next launch of the same attempt', () => {
  it('reports entry "resume" after exit "suspend" and gives the content its data back', () => {
    const saved = session(null, (api) => {
      api.LMSSetValue('cmi.core.lesson_location', 'page-7');
      api.LMSSetValue('cmi.core.lesson_status', 'incomplete');
      api.LMSSetValue('cmi.core.score.raw', '35');
      api.LMSSetValue('cmi.suspend_data', 'blob');
      api.LMSSetValue('cmi.student_preference.language', 'fr');
      api.LMSSetValue('cmi.objectives.0.id', 'obj-1');
      api.LMSSetValue('cmi.objectives.0.status', 'passed');
      api.LMSSetValue('cmi.core.session_time', '00:20:00');
      api.LMSSetValue('cmi.core.exit', 'suspend');
    });
    const { api } = launch(JSON.parse(JSON.stringify(saved)) as Scorm12AttemptState);
    expect(api.LMSGetValue('cmi.core.entry')).toBe('resume');
    expect(api.LMSGetValue('cmi.core.lesson_location')).toBe('page-7');
    expect(api.LMSGetValue('cmi.core.lesson_status')).toBe('incomplete');
    expect(api.LMSGetValue('cmi.core.score.raw')).toBe('35');
    expect(api.LMSGetValue('cmi.suspend_data')).toBe('blob');
    expect(api.LMSGetValue('cmi.student_preference.language')).toBe('fr');
    expect(api.LMSGetValue('cmi.objectives._count')).toBe('1');
    expect(api.LMSGetValue('cmi.objectives.0.status')).toBe('passed');
    expect(api.LMSGetValue('cmi.core.total_time')).toBe('0000:20:00.00');
  });

  it.each(['', 'logout', 'time-out'] as const)('reports entry "" after exit %j', (exit) => {
    const saved = session(null, (api) => {
      api.LMSSetValue('cmi.core.exit', exit);
    });
    expect(launch(saved).api.LMSGetValue('cmi.core.entry')).toBe('');
  });

  it('reports entry "" when the content never set exit', () => {
    const saved = session(null, () => undefined);
    expect(launch(saved).api.LMSGetValue('cmi.core.entry')).toBe('');
  });

  it('reports "ab-initio" only when there is no stored state', () => {
    expect(launch(null).api.LMSGetValue('cmi.core.entry')).toBe('ab-initio');
    expect(launch(undefined).api.LMSGetValue('cmi.core.entry')).toBe('ab-initio');
    expect(launch(FIRST_LAUNCH).api.LMSGetValue('cmi.core.entry')).toBe('');
  });

  it('does not carry exit over: a resumed session that does not suspend again is not resumable', () => {
    const first = session(null, (api) => {
      api.LMSSetValue('cmi.core.exit', 'suspend');
    });
    const second = session(first, () => undefined);
    expect(second.exit).toBe('');
    expect(launch(second).api.LMSGetValue('cmi.core.entry')).toBe('');
  });

  it('keeps adding session time across launches, past 99 hours', () => {
    let saved: Scorm12AttemptState | null = null;
    for (let launchNumber = 0; launchNumber < 3; launchNumber += 1) {
      saved = session(saved, (api) => {
        api.LMSSetValue('cmi.core.session_time', '40:30:15.25');
        api.LMSSetValue('cmi.core.exit', 'suspend');
      });
    }
    expect(saved?.totalTime).toBe('0121:30:45.75');
    expect(launch(saved).api.LMSGetValue('cmi.core.total_time')).toBe('0121:30:45.75');
  });

  it('serves total_time capped at 9999:59:59.99, the most a CMITimespan can say, and keeps the real total', () => {
    const { api } = launch({ ...FIRST_LAUNCH, totalTime: '12000:30:00.00' });
    expect(api.LMSGetValue('cmi.core.total_time')).toBe('9999:59:59.99');
    api.LMSSetValue('cmi.core.session_time', '01:00:00');
    api.LMSFinish('');
    expect(api.snapshot().totalTime).toBe('12001:30:00.00');
    const atTheLimit = launch({ ...FIRST_LAUNCH, totalTime: '9999:59:59.99' });
    expect(atTheLimit.api.LMSGetValue('cmi.core.total_time')).toBe('9999:59:59.99');
  });

  it('counts a session that committed but never called LMSFinish', () => {
    const abandoned = launch();
    abandoned.api.LMSSetValue('cmi.core.session_time', '00:15:00');
    abandoned.api.LMSSetValue('cmi.core.exit', 'suspend');
    abandoned.api.LMSCommit('');
    const saved = abandoned.api.snapshot();
    expect(saved.totalTime).toBe('0000:00:00.00');
    const next = launch(saved);
    expect(next.api.LMSGetValue('cmi.core.entry')).toBe('resume');
    expect(next.api.LMSGetValue('cmi.core.total_time')).toBe('0000:15:00.00');
    next.api.LMSSetValue('cmi.core.session_time', '00:05:00');
    next.api.LMSFinish('');
    expect(next.api.snapshot().totalTime).toBe('0000:20:00.00');
  });

  it('starts the next session with no pending session time', () => {
    const first = session(null, (api) => {
      api.LMSSetValue('cmi.core.session_time', '00:15:00');
    });
    const second = session(first, () => undefined);
    expect(second.totalTime).toBe('0000:15:00.00');
  });
});
