import { describe, expect, it } from 'vitest';
import { type ScormSession } from '@open-lms/db';
import { type LaunchSettings } from '../../package/manifest.js';
import { carriesOn, replay, type ReplayResult, sessionSoFar } from '../replay.js';
import { type SetCall } from '../types.js';

const ITEM_12: LaunchSettings = {
  scormVersion: '1.2',
  masteryScore: 80,
  maxTimeAllowed: null,
  timeLimitAction: null,
  launchData: null,
};
const ITEM_2004 = { scormVersion: '2004', scaledPassingScore: 0.7 } as unknown as LaunchSettings;

function session(settings: LaunchSettings, changes: Partial<ScormSession> = {}): ScormSession {
  return {
    attemptId: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01',
    launchId: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a02',
    packageId: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03',
    scormVersion: settings.scormVersion,
    settings: { ...settings },
    launchHref: 'index.html',
    learner: { id: 'learner-1', name: 'Ada' },
    completed: false,
    kept: { success: 'unknown', scoreRaw: null, scoreScaled: null },
    base: null,
    live: null,
    page: 1,
    applied: 0,
    finished: false,
    secondsBefore: 0,
    unreportedSeconds: 0,
    elapsedSeconds: 60,
    ...changes,
  };
}

const calls = (values: Record<string, string>): SetCall[] =>
  Object.entries(values).map(([element, value]) => ({ element, value }));

type Ran = Extract<ReplayResult, { status: 'ran' }>;

function ran(given: ScormSession, values: Record<string, string>, finish = false): Ran {
  const result = replay(given, calls(values), { finish, maxBytes: 1_000_000 });
  if (result.status !== 'ran') {
    throw new Error(`the commit was not stored: ${result.status}`);
  }
  return result;
}

describe('a SCORM 1.2 session', () => {
  it('is not complete while the content has not said so, whatever the score', () => {
    const { result } = ran(session(ITEM_12), {
      'cmi.core.lesson_status': 'incomplete',
      'cmi.core.score.raw': '95',
    });
    expect(result).toMatchObject({ completed: false, success: 'unknown', scoreRaw: 95 });
    expect(ran(session(ITEM_12), { 'cmi.core.lesson_location': 'p2' }).result.completed).toBe(
      false,
    );
  });

  it('is a fail when it says completed with a score below mastery, at a commit too', () => {
    const values = { 'cmi.core.lesson_status': 'completed', 'cmi.core.score.raw': '40' };
    expect(ran(session(ITEM_12), values).result.success).toBe('failed');
    expect(ran(session(ITEM_12), values, true).result.success).toBe('failed');
  });

  it('is complete when it ends without ever setting a status, as the standard says', () => {
    expect(ran(session(ITEM_12), {}, true).result.completed).toBe(true);
  });

  it('counts the session time once, however many commits it is spread over', () => {
    const first = ran(session(ITEM_12), { 'cmi.core.session_time': '00:01:00' });
    const second = ran(session(ITEM_12, { live: first.state }), {
      'cmi.core.session_time': '00:03:00',
    });
    expect(first.result.totalTimeSeconds).toBe(60);
    expect(second.result.totalTimeSeconds).toBe(180);
    const last = ran(session(ITEM_12, { live: second.state }), {}, true);
    expect(last.result.totalTimeSeconds).toBe(180);
    const nextLaunch = ran(session(ITEM_12, { base: last.state }), {
      'cmi.core.session_time': '00:01:00',
    });
    expect(nextLaunch.result.totalTimeSeconds).toBe(240);
  });

  it('gives a page that is loaded again what it had, and always carries on', () => {
    const { state } = ran(session(ITEM_12), {
      'cmi.suspend_data': 'page=4',
      'cmi.core.exit': 'suspend',
      'cmi.core.session_time': '00:01:00',
    });
    const again = sessionSoFar(session(ITEM_12, { live: state }));
    expect(again.stored).toMatchObject({ suspendData: 'page=4', sessionTime: '' });
    expect(again.calls).toEqual(
      calls({ 'cmi.core.session_time': '00:01:00', 'cmi.core.exit': 'suspend' }),
    );
    expect(carriesOn('1.2', state)).toBe(true);
  });
});

describe('a SCORM 2004 session', () => {
  it('takes completion and success from the content, each on its own', () => {
    const { result } = ran(session(ITEM_2004), {
      'cmi.completion_status': 'completed',
      'cmi.score.scaled': '0.5',
      'cmi.progress_measure': '0.4',
    });
    expect(result).toMatchObject({
      completed: true,
      success: 'failed',
      scoreScaled: 0.5,
      progress: 0.4,
    });
  });

  it('is timed by the session’s own clock when the content reports no time', () => {
    expect(ran(session(ITEM_2004), {}, true).result.totalTimeSeconds).toBe(60);
    const reported = ran(session(ITEM_2004), { 'cmi.session_time': 'PT5S' }, true);
    expect(reported.result.totalTimeSeconds).toBe(5);
  });

  it('says how much time is not reported yet while it is open', () => {
    const unreported = (values: Record<string, string>, finish = false) =>
      ran(session(ITEM_2004), values, finish).result.unreportedSeconds;
    expect(unreported({ 'cmi.location': 'p2' })).toBe(60);
    expect(unreported({ 'cmi.session_time': 'PT5S' })).toBe(0);
    expect(unreported({}, true)).toBe(0);
    expect(ran(session(ITEM_12), {}).result.unreportedSeconds).toBe(0);
  });

  it('counts the session time once over many commits', () => {
    const first = ran(session(ITEM_2004), { 'cmi.session_time': 'PT1M' });
    const last = ran(session(ITEM_2004, { live: first.state }), {}, true);
    expect(last.result.totalTimeSeconds).toBe(60);
  });

  it('carries on after a suspend or a lost session, and starts anew after an exit', () => {
    const suspended = ran(session(ITEM_2004), { 'cmi.exit': 'suspend' }, true);
    const lost = ran(session(ITEM_2004), { 'cmi.location': 'p2' });
    const ended = ran(session(ITEM_2004), { 'cmi.exit': 'normal' }, true);
    expect(carriesOn('2004', suspended.state)).toBe(true);
    expect(carriesOn('2004', lost.state)).toBe(true);
    expect(carriesOn('2004', ended.state)).toBe(false);
  });

  it('takes suspend data of 64,000 characters and not one more', () => {
    const put = (length: number) =>
      ran(session(ITEM_2004), { 'cmi.suspend_data': 'x'.repeat(length) }).state;
    expect(put(64_000)).toMatchObject({ suspendData: 'x'.repeat(64_000) });
    expect(put(64_001)).toMatchObject({ suspendData: 'x'.repeat(64_000) });
  });
});

describe('a round that was given the data of an earlier one', () => {
  const settledBy = (
    settings: LaunchSettings,
    before: Record<string, string>,
    values: Record<string, string>,
    finish = false,
  ) => {
    const base = ran(session(settings), before).state;
    const { result } = ran(session(settings, { base }), values, finish);
    return [result.settled, result.success];
  };

  it('is not settled by a SCORM 1.2 status it did not set', () => {
    const passed = { 'cmi.core.lesson_status': 'passed', 'cmi.core.score.raw': '90' };
    const low = { 'cmi.core.score.raw': '25' };
    const restart = { ...low, 'cmi.core.lesson_status': 'incomplete' };
    expect(settledBy(ITEM_12, passed, low)).toEqual([false, 'unknown']);
    expect(settledBy(ITEM_12, passed, low, true)).toEqual([false, 'unknown']);
    expect(settledBy(ITEM_12, passed, restart, true)[0]).toBe(false);
    expect(settledBy(ITEM_12, passed, { 'cmi.core.lesson_status': 'passed' })).toEqual([
      true,
      'passed',
    ]);
  });

  it('is judged by mastery when it goes on with a lesson that was not done', () => {
    const begun = { 'cmi.core.lesson_status': 'incomplete' };
    const high = { 'cmi.core.score.raw': '95' };
    expect(settledBy(ITEM_12, begun, high, true)).toEqual([false, 'passed']);
  });

  it('is not settled by a SCORM 2004 verdict that only follows from the score', () => {
    const passed = { 'cmi.completion_status': 'completed', 'cmi.score.scaled': '0.9' };
    const low = { 'cmi.score.scaled': '0.25' };
    expect(settledBy(ITEM_2004, passed, low, true)).toEqual([false, 'failed']);
    const done = { ...low, 'cmi.completion_status': 'completed' };
    expect(settledBy(ITEM_2004, passed, done)).toEqual([true, 'failed']);
  });

  it('remembers over commits which status its content set', () => {
    const passed = { 'cmi.core.lesson_status': 'passed', 'cmi.core.score.raw': '90' };
    const { state: base } = ran(session(ITEM_12), passed);
    const first = ran(session(ITEM_12, { base }), { 'cmi.core.lesson_status': 'failed' });
    const open = session(ITEM_12, { base: first.base, live: first.state });
    expect(ran(open, { 'cmi.core.score.raw': '60' }).result.settled).toBe(true);
  });
});

describe('what the browser says', () => {
  it('is held to the library’s rules: a value it would refuse is left out and counted', () => {
    const result = ran(session(ITEM_12), {
      'cmi.core.lesson_status': 'finished',
      'cmi.core.student_id': 'someone-else',
      'cmi.core.lesson_location': 'p3',
    });
    expect(result.refusedCalls).toBe(2);
    expect(result.state).toMatchObject({ lessonStatus: 'not attempted', lessonLocation: 'p3' });
  });

  it('is refused as a whole once an attempt keeps more than is allowed', () => {
    const live = ran(session(ITEM_12), {}).state as Record<string, unknown>;
    const large = session(ITEM_12, { live: { ...live, comments: 'é'.repeat(3_000) } });
    const status = (maxBytes: number) => replay(large, [], { finish: false, maxBytes }).status;
    expect(status(10_000)).toBe('ran');
    // Bytes count, not characters.
    expect(status(5_000)).toBe('too_large');
  });
});
