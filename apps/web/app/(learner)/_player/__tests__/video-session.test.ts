import type { AttemptProgress, LaunchResponse } from '@open-lms/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ATTEMPT_ID, attemptProgress, LAUNCH_ID, launchAnswer } from '../../../../test/learning';
import { fakeVideo } from '../../../../test/fake-video';
import { sendProgress, type ClientResult } from '../../_client/learner-api';
import type { ReporterView } from '../reporter';
import { resumeAt } from '../resume-at';
import { startVideoSession, type SessionFlags } from '../video-session';

vi.mock('../../_client/learner-api', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../_client/learner-api')),
  sendProgress: vi.fn(),
}));

const DONE = '2026-12-05T10:00:00.000Z';
const OTHER_LAUNCH = '4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a';
type Answer = ClientResult<AttemptProgress>;
const ok = (over: Partial<AttemptProgress> = {}): Answer => ({
  ok: true,
  data: attemptProgress(over),
});
const OFFLINE: Answer = { ok: false, failure: { code: 'offline', status: 0, requestId: null } };
/** The figures of the last report, without the launch it names. */
const lastReport = () => {
  const body = vi.mocked(sendProgress).mock.calls.at(-1)?.[1];
  if (body === undefined) {
    return undefined;
  }
  const { launchId: _launch, ...figures } = body;
  return figures;
};
const reports = () => vi.mocked(sendProgress).mock.calls.length;
const setVisibility = (value: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { value, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

const sessions: { dispose(): Promise<void> }[] = [];

async function open(launch: LaunchResponse = launchAnswer(), duration = 720) {
  const player = fakeVideo(duration);
  const views: ReporterView[] = [];
  const flags: Partial<SessionFlags> = {};
  const serverTotal = vi.fn(async (): Promise<number | null> => null);
  const session = startVideoSession(player.video, launch, {
    show: (view) => views.push(view),
    flag: (next) => Object.assign(flags, next),
    serverTotal,
  });
  const { state, fire } = player;
  sessions.push(session);
  return {
    ...player,
    session,
    views,
    flags,
    serverTotal,
    async loaded() {
      state.readyState = 1;
      fire('loadedmetadata');
      await vi.advanceTimersByTimeAsync(0);
      fire('playing');
    },
    /** The video plays for this long, saying where it is four times a second. */
    async play(seconds: number) {
      for (let step = 0; step < seconds * 4; step += 1) {
        state.currentTime += 0.25 * state.playbackRate;
        await vi.advanceTimersByTimeAsync(250);
        fire('timeupdate');
      }
    },
    pause() {
      state.paused = true;
      fire('pause');
    },
    resume() {
      state.paused = false;
      fire('playing');
    },
    seek(to: number) {
      state.seeking = true;
      state.currentTime = to;
      fire('seeking');
      state.seeking = false;
      fire('seeked');
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(sendProgress).mockReset().mockResolvedValue(ok());
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
});
afterEach(async () => {
  await Promise.all(sessions.splice(0).map((session) => session.dispose()));
  vi.useRealTimers();
});

describe('where a video carries on from', () => {
  const at = (resumePositionSeconds: number, over: Partial<LaunchResponse> = {}) =>
    launchAnswer({ resumePositionSeconds, ...over });

  it('is where the learner stopped', () => {
    expect(resumeAt(at(312), 720)).toBe(312);
  });

  it('is the start once the course is completed', () => {
    expect(resumeAt(at(700, { attempt: attemptProgress({ completedAt: DONE }) }), 720)).toBe(0);
  });

  it('is the start when the learner stopped at the very end', () => {
    expect(resumeAt(at(719), 720)).toBe(0);
  });

  it('is the start when the real video is shorter than where the learner stopped', () => {
    expect(resumeAt(at(700), 600)).toBe(0);
  });

  it('is the start when the stored position is only the typed length of a longer video', () => {
    expect(resumeAt(at(720), 1800)).toBe(0);
  });

  it('is where the learner stopped when the browser does not know the length yet', () => {
    expect(resumeAt(at(312), Number.NaN)).toBe(312);
  });
});

describe('a video session', () => {
  it('moves to where the learner stopped and starts playing once the video is known', async () => {
    const player = await open(launchAnswer({ resumePositionSeconds: 312 }));
    await player.loaded();
    expect(player.state.currentTime).toBe(312);
    expect(player.video.play).toHaveBeenCalledTimes(1);
  });

  it('reports the position and the play time on the server’s beat', async () => {
    const player = await open();
    await player.loaded();
    await player.play(30);
    expect(sendProgress).toHaveBeenCalledTimes(1);
    expect(sendProgress).toHaveBeenCalledWith(ATTEMPT_ID, {
      launchId: LAUNCH_ID,
      positionSeconds: 30,
      watchedSeconds: 30,
    });
  });

  it('names its own launch in every report, so the server can tell an older player apart', async () => {
    const player = await open(launchAnswer({ launchId: OTHER_LAUNCH }));
    await player.loaded();
    await player.play(10);
    player.pause();
    await player.play(30);
    const named = vi.mocked(sendProgress).mock.calls.map(([, body]) => body.launchId);
    expect(named.length).toBeGreaterThan(1);
    expect(new Set(named)).toEqual(new Set([OTHER_LAUNCH]));
  });

  it('counts on from the play time the server had at launch', async () => {
    const launch = launchAnswer({ attempt: attemptProgress({ timeSpentSeconds: 100 }) });
    const player = await open(launch);
    await player.loaded();
    await player.play(30);
    expect(lastReport()?.watchedSeconds).toBe(130);
  });

  it('reports at once on pause', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    player.pause();
    expect(lastReport()).toEqual({ positionSeconds: 10, watchedSeconds: 10 });
  });

  it('adds no play time for seeking forward, but reports the new position', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    player.seek(600);
    await player.play(5);
    player.pause();
    expect(lastReport()).toEqual({ positionSeconds: 605, watchedSeconds: 15 });
  });

  it('counts a part watched again after seeking back', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    player.seek(0);
    await player.play(10);
    player.pause();
    expect(lastReport()).toEqual({ positionSeconds: 10, watchedSeconds: 20 });
  });

  it('counts real time at double speed, and says the speed is faster than normal', async () => {
    const player = await open();
    await player.loaded();
    player.state.playbackRate = 2;
    player.fire('ratechange');
    await player.play(10);
    player.pause();
    expect(lastReport()).toEqual({ positionSeconds: 20, watchedSeconds: 10 });
    expect(player.flags.fast).toBe(true);
  });

  it('stops saying so once the speed is normal again', async () => {
    const player = await open();
    await player.loaded();
    player.state.playbackRate = 2;
    player.fire('ratechange');
    player.state.playbackRate = 1;
    player.fire('ratechange');
    expect(player.flags.fast).toBe(false);
  });

  it('adds nothing for buffering', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    player.fire('waiting');
    await vi.advanceTimersByTimeAsync(20_000);
    player.resume();
    await player.play(5);
    player.pause();
    expect(lastReport()?.watchedSeconds).toBe(15);
  });
});

describe('a tab that is hidden, asleep or going away', () => {
  it('reports at once when the tab is hidden', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    setVisibility('hidden');
    expect(lastReport()).toEqual({ positionSeconds: 10, watchedSeconds: 10 });
  });

  it('keeps counting a video that plays on in a hidden tab', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    setVisibility('hidden');
    await player.play(10);
    player.pause();
    expect(lastReport()?.watchedSeconds).toBe(20);
  });

  it('reports at once when the page is going away', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    window.dispatchEvent(new Event('pagehide'));
    expect(lastReport()).toEqual({ positionSeconds: 10, watchedSeconds: 10 });
  });

  it('reports nothing on leaving a video that never played', async () => {
    const player = await open();
    setVisibility('hidden');
    window.dispatchEvent(new Event('pagehide'));
    await player.session.dispose();
    expect(sendProgress).not.toHaveBeenCalled();
  });

  it('adds only what played when the laptop slept between two position updates', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    vi.setSystemTime(Date.now() + 3_600_000);
    player.state.currentTime += 0.25;
    player.fire('timeupdate');
    player.pause();
    expect(lastReport()?.watchedSeconds).toBe(10.25);
  });

  it('asks the server where the attempt stands when the tab is shown again, and takes a higher total', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    player.pause();
    player.serverTotal.mockResolvedValue(300);
    setVisibility('hidden');
    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(0);
    player.resume();
    await player.play(30);
    player.pause();
    expect(lastReport()?.watchedSeconds).toBe(330);
  });

  it('tries a failed report at once when the browser is online again', async () => {
    vi.mocked(sendProgress).mockResolvedValueOnce(OFFLINE).mockResolvedValueOnce(OFFLINE);
    const player = await open();
    await player.loaded();
    await player.play(30);
    await player.play(2);
    const before = reports();
    window.dispatchEvent(new Event('online'));
    expect(reports()).toBe(before + 1);
    expect(player.views.at(-1)?.retrying).toBe(true);
  });
});

describe('what a session tells the page', () => {
  it('passes on the server’s answer', async () => {
    vi.mocked(sendProgress).mockResolvedValue(ok({ progress: 0.25, timeSpentSeconds: 30 }));
    const player = await open();
    await player.loaded();
    await player.play(30);
    expect(player.views.at(-1)?.server.progress).toBe(0.25);
  });

  it('passes on a completion that arrives while the video still plays, then reports no more', async () => {
    vi.mocked(sendProgress).mockResolvedValue(ok({ progress: 1, completedAt: DONE }));
    const player = await open();
    await player.loaded();
    await player.play(30);
    expect(player.views.at(-1)?.server.completedAt).toBe(DONE);
    expect(player.state.paused).toBe(false);
    await player.play(120);
    player.pause();
    expect(sendProgress).toHaveBeenCalledTimes(1);
  });

  it('says the video ended', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    player.state.ended = true;
    player.fire('ended');
    expect(player.flags.ended).toBe(true);
    expect(lastReport()).toEqual({ positionSeconds: 10, watchedSeconds: 10 });
  });

  it('says the video cannot be played when it fails before anything loaded', async () => {
    const player = await open();
    player.fire('error');
    expect(player.flags.broken).toBe('cannot_play');
  });

  it('says the video was interrupted when it fails part of the way through', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    player.fire('error');
    expect(player.flags.broken).toBe('interrupted');
  });

  it('loads the video again from where it broke', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    player.fire('error');
    player.session.reload();
    expect(player.video.load).toHaveBeenCalledTimes(1);
    player.state.currentTime = 0;
    await player.loaded();
    expect(player.state.currentTime).toBe(10);
    expect(player.flags.broken).toBeNull();
  });

  it('says the video is slow after 15 seconds with nothing loaded, until it loads', async () => {
    const player = await open();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(player.flags.slow).toBe(true);
    await player.loaded();
    expect(player.flags.slow).toBe(false);
  });
});

describe('letting go of a session', () => {
  it('pauses and saves when another tab takes the course over', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    await player.session.release();
    expect(player.video.pause).toHaveBeenCalled();
    expect(lastReport()).toEqual({ positionSeconds: 10, watchedSeconds: 10 });
  });

  it('saves the last stretch when the page is left, and then listens to nothing', async () => {
    const player = await open();
    await player.loaded();
    await player.play(10);
    await player.session.dispose();
    expect(lastReport()).toEqual({ positionSeconds: 10, watchedSeconds: 10 });
    await player.play(60);
    player.pause();
    window.dispatchEvent(new Event('pagehide'));
    expect(sendProgress).toHaveBeenCalledTimes(1);
  });
});

describe('playing again after a pause', () => {
  it('asks the server at once after a long one: the course may have been opened elsewhere', async () => {
    const player = await open();
    await player.loaded();
    await player.play(5);
    player.pause();
    await vi.advanceTimersByTimeAsync(60_000);
    const before = reports();
    player.resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(reports()).toBe(before + 1);
  });

  it('keeps to the beat after a short one', async () => {
    vi.mocked(sendProgress).mockResolvedValue(ok({ timeSpentSeconds: 5 }));
    const player = await open();
    await player.loaded();
    await player.play(5);
    player.pause();
    await vi.advanceTimersByTimeAsync(2000);
    const before = reports();
    player.resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(reports()).toBe(before);
  });

  it('carries on beat by beat after asking', async () => {
    vi.mocked(sendProgress).mockResolvedValue(ok({ timeSpentSeconds: 5 }));
    const player = await open();
    await player.loaded();
    await player.play(5);
    player.pause();
    await vi.advanceTimersByTimeAsync(60_000);
    const before = reports();
    player.resume();
    await player.play(31);
    expect(reports()).toBe(before + 2);
  });
});
