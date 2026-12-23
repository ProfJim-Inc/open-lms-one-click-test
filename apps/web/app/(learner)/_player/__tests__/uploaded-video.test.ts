import type { LaunchResponse, Playback } from '@open-lms/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeVideo } from '../../../../test/fake-video';
import {
  ATTEMPT_ID,
  attemptProgress,
  LAUNCH_ID,
  playback,
  uploadedLaunch,
} from '../../../../test/learning';
import { renewPlayback, sendProgress, type ClientResult } from '../../_client/learner-api';
import { startVideoSession, type SessionFlags } from '../video-session';

vi.mock('../../_client/learner-api', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../_client/learner-api')),
  sendProgress: vi.fn(),
  renewPlayback: vi.fn(),
}));

const HALF_HOUR = 1800;
const OTHER_FILE = '6f7a8b9c-0d1e-4f2a-9b3c-5d6e7f8a9b0c';
const at = (name: string) => `/learner-api/media/videos/${name}`;
const next = (name = 'second', over: Partial<Playback> = {}): ClientResult<Playback> => ({
  ok: true,
  data: playback({ url: `/media/videos/${name}`, ...over }),
});
const refused = (code: string, status: number): ClientResult<Playback> => ({
  ok: false,
  failure: { code, status, requestId: null },
});
const OFFLINE = refused('offline', 0);
const asked = () => vi.mocked(renewPlayback).mock.calls.length;
const answers = (result: ClientResult<Playback>) =>
  vi.mocked(renewPlayback).mockResolvedValue(result);
const lastPosition = () => vi.mocked(sendProgress).mock.calls.at(-1)?.[1].positionSeconds;
const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

const sessions: { dispose(): Promise<void> }[] = [];

async function open(launch: LaunchResponse = uploadedLaunch(), loads = true) {
  const player = fakeVideo();
  const flags: Partial<SessionFlags> = {};
  const session = startVideoSession(player.video, launch, {
    show: () => undefined,
    flag: (changed) => Object.assign(flags, changed),
    serverTotal: async () => null,
  });
  sessions.push(session);
  const { state, fire } = player;
  const watch = {
    ...player,
    session,
    flags,
    async loaded() {
      state.readyState = 1;
      fire('loadedmetadata');
      await pass(0);
      if (!state.paused) {
        fire('playing');
      }
    },
    async play(seconds: number) {
      for (let step = 0; step < seconds; step += 1) {
        state.currentTime += state.playbackRate;
        await pass(1);
        fire('timeupdate');
      }
    },
    pause() {
      state.paused = true;
      fire('pause');
    },
    async breaks() {
      player.breaks();
      await pass(0);
    },
  };
  if (loads) {
    await watch.loaded();
  }
  return watch;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(sendProgress).mockReset().mockResolvedValue({ ok: true, data: attemptProgress() });
  vi.mocked(renewPlayback).mockReset();
  answers(next());
});
afterEach(async () => {
  await Promise.all(sessions.splice(0).map((session) => session.dispose()));
  vi.useRealTimers();
});

describe('an address that runs out while the video plays', () => {
  it('is replaced a minute before, at the same place, speed and still playing', async () => {
    const { play, addresses, state, loaded } = await open();
    state.playbackRate = 1.5;
    await play(HALF_HOUR - 62);
    expect(asked()).toBe(0);
    await play(3);
    expect(renewPlayback).toHaveBeenCalledExactlyOnceWith(ATTEMPT_ID, LAUNCH_ID);
    expect(addresses).toEqual([at('second')]);

    await loaded();
    expect(state.currentTime).toBeGreaterThan((HALF_HOUR - 63) * 1.5);
    expect(state.paused).toBe(false);
    expect(state.playbackRate).toBe(1.5);
  });

  it('is replaced again when the next one runs out', async () => {
    const { play, addresses, loaded } = await open();
    await play(HALF_HOUR - 59);
    await loaded();
    answers(next('third'));
    await play(HALF_HOUR - 59);
    expect(addresses).toEqual([at('second'), at('third')]);
  });

  it('never saves the start of the video as the place while the new one loads', async () => {
    const { play, session } = await open();
    await play(HALF_HOUR - 59);
    await session.dispose();
    expect(lastPosition()).toBeGreaterThan(HALF_HOUR - 65);
  });

  it('does not ask twice while an answer is on its way', async () => {
    vi.mocked(renewPlayback).mockReturnValue(new Promise(() => undefined));
    const { play, breaks } = await open();
    await play(HALF_HOUR - 59);
    await breaks();
    expect(asked()).toBe(1);
  });

  it('plays on when there is no answer, and asks again a little later', async () => {
    answers(OFFLINE);
    const { play, addresses, flags } = await open();
    await play(HALF_HOUR - 59);
    expect(asked()).toBe(1);
    expect(flags.broken ?? null).toBeNull();
    answers(next());
    await play(6);
    expect(addresses).toEqual([at('second')]);
  });
});

describe('an address that ran out while the video was paused', () => {
  it('is left alone until the learner plays on, and then replaced', async () => {
    const { pause, video, addresses, loaded, state, play } = await open();
    await play(100);
    pause();
    await pass(5 * HALF_HOUR);
    expect(asked()).toBe(0);

    void video.play();
    await pass(0);
    expect(addresses).toEqual([at('second')]);
    await loaded();
    expect(state.currentTime).toBe(100);
    expect(state.paused).toBe(false);
  });

  it('is replaced when the learner looks for another place, and stays paused there', async () => {
    const { pause, state, breaks, loaded, addresses, play } = await open();
    await play(10);
    pause();
    await pass(2 * HALF_HOUR);
    state.currentTime = 400;
    await breaks();
    expect(addresses).toEqual([at('second')]);
    await loaded();
    expect(state.currentTime).toBe(400);
    expect(state.paused).toBe(true);
  });
});

describe('a file that was replaced', () => {
  it('plays from its start, and that is the place that is saved', async () => {
    answers(next('second', { videoId: OTHER_FILE }));
    const { play, breaks, loaded, state, session } = await open();
    await play(200);
    await breaks();
    await loaded();
    expect(state.currentTime).toBe(0);
    expect(state.paused).toBe(false);
    await session.dispose();
    expect(lastPosition()).toBe(0);
  });
});

describe('a video that breaks', () => {
  it('before it began still starts where the learner stopped', async () => {
    const { breaks, loaded, state } = await open(
      uploadedLaunch({ resumePositionSeconds: 312 }),
      false,
    );
    await breaks();
    await loaded();
    expect(state.currentTime).toBe(312);
    expect(state.paused).toBe(false);
  });

  it('is said to have stopped when the new address breaks too, but not when it broke long ago', async () => {
    const { breaks, loaded, flags, play } = await open();
    await breaks();
    await loaded();
    await play(40);
    await breaks();
    expect(flags.broken ?? null).toBeNull();
    await loaded();
    await breaks();
    expect(flags.broken).toBe('interrupted');
    expect(asked()).toBe(2);
  });

  it('keeps the place when the learner presses the play button of the browser', async () => {
    answers(OFFLINE);
    const { breaks, play, loaded, state, video, session } = await open();
    await play(50);
    await breaks();
    // Chrome loads a broken video from its start again, and that fails as well.
    state.currentTime = 0;
    void video.play();
    await breaks();
    answers(next());
    window.dispatchEvent(new Event('online'));
    await pass(0);
    await loaded();
    expect(state.currentTime).toBe(50);
    expect(state.paused).toBe(false);
    await session.dispose();
    expect(
      vi.mocked(sendProgress).mock.calls.map(([, body]) => body.positionSeconds),
    ).not.toContain(0);
  });

  it('leaves the start to the learner after the browser refused to start by itself', async () => {
    const { video, breaks, loaded, state } = await open(undefined, false);
    vi.mocked(video.play).mockRejectedValue(new DOMException('no', 'NotAllowedError'));
    await loaded();
    expect(video.play).toHaveBeenCalledTimes(1);
    await breaks();
    await loaded();
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(state.paused).toBe(true);
  });

  it('asks for a new address only after the last place was saved', async () => {
    let saved: () => void = () => undefined;
    const { breaks, play } = await open();
    await play(5);
    vi.mocked(sendProgress).mockReturnValue(
      new Promise((resolve) => (saved = () => resolve({ ok: true, data: attemptProgress() }))),
    );
    await breaks();
    expect(asked()).toBe(0);
    saved();
    await pass(0);
    expect(asked()).toBe(1);
  });

  it('without a connection waits, and carries on by itself once it is back', async () => {
    answers(OFFLINE);
    const { breaks, flags, addresses, play, loaded, state } = await open();
    await play(50);
    await breaks();
    expect(flags.broken).toBe('interrupted');
    expect(addresses).toEqual([]);

    answers(next());
    window.dispatchEvent(new Event('online'));
    await pass(0);
    expect(flags.broken).toBeNull();
    await loaded();
    expect(state.currentTime).toBe(50);
    expect(state.paused).toBe(false);
  });

  it('comes back by itself once the LMS answers again, though the connection was never lost', async () => {
    answers(refused('unexpected', 502));
    const { breaks, flags, addresses, play, loaded, state } = await open();
    await play(50);
    await breaks();
    expect(flags.broken).toBe('interrupted');
    await pass(16);
    expect(asked()).toBe(3);
    expect(addresses).toEqual([]);

    answers(next());
    await pass(20);
    expect(addresses).toEqual([at('second')]);
    expect(flags.broken).toBeNull();
    await loaded();
    expect(state.currentTime).toBe(50);
    expect(state.paused).toBe(false);
    await pass(60);
    expect(asked()).toBe(4);
  });

  it('keeps asking after the learner pressed the play button of the browser in vain', async () => {
    answers(refused('unexpected', 502));
    const { breaks, addresses, play, loaded, state, video } = await open();
    await play(50);
    await breaks();
    void video.play();
    await breaks();
    answers(next());
    await pass(6);
    expect(addresses).toEqual([at('second')]);
    await loaded();
    expect(state.paused).toBe(false);
  });

  it('still renews its address after the play button of the browser got it going', async () => {
    const { breaks, addresses, play, loaded, video } = await open(undefined, false);
    await breaks();
    await breaks();
    void video.play();
    await loaded();
    await play(HALF_HOUR - 70);
    expect(addresses).toEqual([at('second')]);
    answers(next('third'));
    await play(12);
    expect(addresses).toEqual([at('second'), at('third')]);
  });

  it('comes back without starting to play once it was away for minutes', async () => {
    answers(refused('unexpected', 502));
    const { breaks, addresses, play, loaded, state } = await open();
    await play(50);
    await breaks();
    await pass(130);
    answers(next());
    await pass(31);
    expect(addresses).toEqual([at('second')]);
    await loaded();
    expect(state.currentTime).toBe(50);
    expect(state.paused).toBe(true);
  });

  it('plays however late it is when the learner asks for another try', async () => {
    answers(refused('unexpected', 502));
    const { breaks, play, loaded, state, session } = await open();
    await play(50);
    await breaks();
    await pass(200);
    answers(next());
    session.reload();
    await pass(0);
    await loaded();
    expect(state.paused).toBe(false);
  });
});

describe('a video whose new addresses break too, as when the storage is down', () => {
  it('is loaded again by itself, less and less often', async () => {
    const { breaks, flags, addresses, play } = await open();
    await play(50);
    await breaks();
    await breaks();
    expect(flags.broken).toBe('interrupted');
    expect(addresses).toHaveLength(1);
    for (const [seconds, loads] of [
      [5, 2],
      [14, 2],
      [1, 3],
      [29, 3],
      [1, 4],
    ] as const) {
      await pass(seconds);
      expect(addresses).toHaveLength(loads);
      if (flags.broken === null) {
        await breaks();
      }
    }
  });

  it('plays on at the same place when the storage is back soon', async () => {
    const { breaks, flags, addresses, play, loaded, state } = await open();
    await play(50);
    await breaks();
    await breaks();
    await pass(5);
    expect(addresses).toHaveLength(2);
    await loaded();
    expect(flags.broken).toBeNull();
    expect(state.currentTime).toBe(50);
    expect(state.paused).toBe(false);
  });

  it.each([
    ['nothing of it loads', false],
    ['it begins to load each time', true],
  ])('comes back without a sound when that took minutes and %s', async (_how, begins) => {
    const { breaks, flags, play, loaded, state, fire } = await open();
    await play(50);
    await breaks();
    for (let waited = 0; waited < 300; waited += 5) {
      if (flags.broken !== 'interrupted') {
        if (begins) {
          fire('loadedmetadata');
        }
        await breaks();
      }
      await pass(5);
    }
    window.dispatchEvent(new Event('online'));
    await pass(0);
    await loaded();
    expect(state.currentTime).toBe(50);
    expect(state.paused).toBe(true);
  });

  it('plays when the learner pressed play while it was away for minutes', async () => {
    const { breaks, play, loaded, state, video } = await open();
    await play(50);
    await breaks();
    await breaks();
    await pass(4);
    vi.mocked(renewPlayback).mockResolvedValue(refused('unexpected', 502));
    await pass(200);
    void video.play();
    answers(next());
    await pass(31);
    await loaded();
    expect(state.paused).toBe(false);
  });

  it('is left alone when nothing of it ever loaded: the browser may not know the format', async () => {
    const { breaks, flags } = await open(undefined, false);
    await breaks();
    await breaks();
    expect(flags.broken).toBe('cannot_play');
    await pass(2 * HALF_HOUR);
    expect(asked()).toBe(1);
    expect(flags.broken).toBe('cannot_play');
  });
});

describe('a video that waits for more', () => {
  it('on a slow connection says so and does not start over', async () => {
    const { fire, addresses, flags } = await open();
    fire('waiting');
    await pass(15);
    expect(asked()).toBe(1);
    expect(addresses).toEqual([]);
    expect(flags.slow).toBe(true);
    fire('playing');
    expect(flags.slow).toBe(false);
  });

  it('asks nothing when more comes in time', async () => {
    const { fire } = await open();
    fire('waiting');
    await pass(14);
    fire('playing');
    await pass(60);
    expect(asked()).toBe(0);
  });

  it.each([3, 15])('loads again once a connection lost for %i seconds is back', async (seconds) => {
    answers(OFFLINE);
    const { fire, addresses } = await open();
    fire('waiting');
    await pass(seconds);
    answers(next());
    window.dispatchEvent(new Event('online'));
    await pass(0);
    expect(addresses).toEqual([at('second')]);
  });

  it('loads again from the same place when the learner asks for that', async () => {
    const { fire, addresses, session, flags, play, loaded, state } = await open();
    await play(70);
    fire('waiting');
    await pass(15);
    session.reload();
    await pass(0);
    expect(flags.slow).toBe(false);
    expect(addresses).toEqual([at('second')]);
    await loaded();
    expect(state.currentTime).toBe(70);
  });

  it('for a file that is gone moves to the new one', async () => {
    answers(next('second', { videoId: OTHER_FILE }));
    const { fire, addresses } = await open();
    fire('waiting');
    await pass(15);
    expect(addresses).toEqual([at('second')]);
  });
});

describe('a learner who may no longer watch', () => {
  it('is told why, and nothing more is asked or loaded', async () => {
    answers(refused('not_enrolled', 403));
    const { breaks, flags, addresses } = await open();
    await breaks();
    expect(flags.refused).toEqual({ code: 'not_enrolled', requestId: null });
    await pass(600);
    expect(asked()).toBe(1);
    expect(addresses).toEqual([]);
  });
});

it('leaves the saved place alone when another tab takes over before the video began', async () => {
  const { session } = await open(uploadedLaunch({ resumePositionSeconds: 312 }), false);
  await session.release();
  expect(lastPosition() ?? 312).toBe(312);
});

it('does not start again in a tab that another one took over while it was loading', async () => {
  const { session, breaks, loaded, state } = await open();
  await breaks();
  await session.release();
  await loaded();
  expect(state.paused).toBe(true);
});

it('asks for nothing after the page has gone', async () => {
  const { session, fire } = await open();
  fire('waiting');
  await session.dispose();
  await pass(2 * HALF_HOUR);
  window.dispatchEvent(new Event('online'));
  expect(asked()).toBe(0);
});
