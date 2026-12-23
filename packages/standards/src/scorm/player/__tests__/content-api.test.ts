import { describe, expect, it } from 'vitest';
import { contentApi, type PlayerSession } from '../content-api.js';
import { type SetCall } from '../queue.js';

type Api = Record<string, (...args: unknown[]) => string>;

function opened(changes: Partial<PlayerSession> = {}, refuse = false) {
  const kept: SetCall[] = [];
  const commits: boolean[] = [];
  let holds = 0;
  const session: PlayerSession = {
    settings: { scormVersion: '1.2', masteryScore: 80 },
    learner: { id: 'learner-1', name: 'Ada' },
    stored: null,
    page: 1,
    finished: false,
    launchHref: 'index.html',
    maxStateBytes: 100_000,
    ...changes,
  };
  const { name, api } = contentApi(session, {
    add: (call) => void kept.push(call),
    commit: (finish) => {
      if (refuse) {
        throw new Error('this player stopped: superseded');
      }
      commits.push(finish);
    },
    hold: () => {
      holds += 1;
    },
  });
  return { name, api: api as Api, kept, commits, holds: () => holds };
}

describe('the SCORM 1.2 API in the page', () => {
  it('has the standard’s functions and nothing else', () => {
    const { name, api } = opened();
    expect(name).toBe('API');
    expect(Object.keys(api).sort()).toEqual([
      'LMSCommit',
      'LMSFinish',
      'LMSGetDiagnostic',
      'LMSGetErrorString',
      'LMSGetLastError',
      'LMSGetValue',
      'LMSInitialize',
      'LMSSetValue',
    ]);
  });

  it('keeps what the library takes, as text, and not what it refuses', () => {
    const { api, kept, commits } = opened();
    api.LMSInitialize('');
    expect(api.LMSGetValue('cmi.core.student_name')).toBe('Ada');
    expect(api.LMSSetValue('cmi.core.score.raw', 90)).toBe('true');
    expect(api.LMSSetValue('cmi.core.student_id', 'x')).toBe('false');
    expect(kept).toEqual([{ element: 'cmi.core.score.raw', value: '90' }]);
    api.LMSCommit('');
    api.LMSFinish('');
    expect(commits).toEqual([false, true]);
  });

  it('sends no value longer than the server takes', () => {
    const { api, kept } = opened({ settings: { scormVersion: '2004' } });
    api.Initialize('');
    expect(api.SetValue('cmi.suspend_data', 'x'.repeat(200_000))).toBe('true');
    expect(kept[0].value).toHaveLength(90_000);
  });

  it.each([
    ['1.2', 'LMS', 'cmi.comments', '101'],
    ['2004', '', 'cmi.suspend_data', '391'],
  ])('refuses a SCORM %s commit of more than is stored, until it fits', (...given) => {
    const [scormVersion, prefix, element, error] = given;
    const settings = { scormVersion } as PlayerSession['settings'];
    const { api, commits, holds } = opened({ settings, maxStateBytes: 3_000 });
    api[`${prefix}Initialize`]('');
    api[`${prefix}SetValue`](element, 'x'.repeat(3_000));
    expect(api[`${prefix}Commit`]('')).toBe('false');
    expect(api[`${prefix}GetLastError`]()).toBe(error);
    expect(api[`${prefix}GetDiagnostic`]('')).toContain('3000 bytes');
    expect([commits, holds()]).toEqual([[], 1]);
    if (scormVersion === '2004') {
      api.SetValue(element, 'short');
      expect(api.Commit('')).toBe('true');
      expect(commits).toEqual([false]);
    }
  });

  it('tells the content when nothing can be saved any more', () => {
    const { api } = opened({}, true);
    api.LMSInitialize('');
    expect(api.LMSCommit('')).toBe('false');
    expect(api.LMSGetLastError()).toBe('101');
  });
});

describe('the SCORM 2004 API in the page', () => {
  it('works the same way under its own name', () => {
    const { name, api, kept, commits } = opened({ settings: { scormVersion: '2004' } });
    expect(name).toBe('API_1484_11');
    api.Initialize('');
    api.SetValue('cmi.completion_status', 'completed');
    expect(kept).toEqual([{ element: 'cmi.completion_status', value: 'completed' }]);
    api.Commit('');
    api.Terminate('');
    expect(commits).toEqual([false, true]);
  });
});
