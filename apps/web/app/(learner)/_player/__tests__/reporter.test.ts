import type { AttemptProgress } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { attemptProgress } from '../../../../test/learning';
import type { ClientResult } from '../../_client/learner-api';
import { createReporter, type ReportFigures, type ReporterView } from '../reporter';

const EVERY = 30;
const DONE = '2026-12-05T10:00:00.000Z';
type Answer = ClientResult<AttemptProgress>;
const ok = (over: Partial<AttemptProgress> = {}): Answer => ({
  ok: true,
  data: attemptProgress(over),
});
const refused = (code: string, status: number, requestId: string | null = null): Answer => ({
  ok: false,
  failure: { code, status, requestId },
});
const OFFLINE = refused('offline', 0);
const tick = async () => {
  for (let turn = 0; turn < 5; turn += 1) {
    await Promise.resolve();
  }
};

/** A player, a clock and a web server the test drives by hand. */
function setUp(attempt = attemptProgress()) {
  let now = 0;
  let nextId = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  const waiting: ((answer: Answer) => void)[] = [];
  const sent: ReportFigures[] = [];
  const views: ReporterView[] = [];
  const adopted: number[] = [];
  const video = { positionSeconds: 0, watchedSeconds: 0, playing: true, visible: true };
  const reporter = createReporter(
    { attempt, everySeconds: EVERY },
    {
      send: (body) => {
        sent.push(body);
        return new Promise<Answer>((resolve) => waiting.push(resolve));
      },
      later: (run, ms) => {
        const id = (nextId += 1);
        timers.set(id, { at: now + ms, run });
        return () => timers.delete(id);
      },
      jitter: () => 0,
      reading: () => ({ ...video }),
      adopt: (total) => adopted.push(total),
      show: (view) => views.push(view),
    },
  );
  const due = () =>
    [...timers].filter(([, timer]) => timer.at <= now).sort((a, b) => a[1].at - b[1].at);
  return {
    reporter,
    sent,
    views,
    adopted,
    video,
    view: () => views.at(-1),
    /** Time passes; while the video plays, its position and play time move with it. */
    async pass(seconds: number) {
      for (let passed = 0; passed < seconds; passed += 1) {
        now += 1000;
        if (video.playing) {
          video.positionSeconds += 1;
          video.watchedSeconds += 1;
        }
        for (const [id, timer] of due()) {
          timers.delete(id);
          timer.run();
        }
        await tick();
      }
    },
    /** The web server answers the oldest report still waiting. */
    async answer(answer: Answer) {
      waiting.shift()?.(answer);
      await tick();
    },
    pause() {
      video.playing = false;
      reporter.now();
    },
    play() {
      video.playing = true;
      reporter.wake();
    },
  };
}

/** A player whose every report so far the server has credited in full. */
async function playedFor(seconds: number) {
  const player = setUp();
  player.reporter.wake();
  await player.pass(seconds);
  while (player.sent.length > player.views.length) {
    await player.answer(ok({ timeSpentSeconds: player.sent[player.views.length]?.watchedSeconds }));
  }
  return player;
}

describe('when a playing video reports', () => {
  it('says nothing before the first beat', async () => {
    const player = setUp();
    player.reporter.wake();
    await player.pass(EVERY - 1);
    expect(player.sent).toEqual([]);
  });

  it('reports the position and the total play time on the beat the server asked for', async () => {
    const player = setUp();
    player.reporter.wake();
    await player.pass(EVERY);
    expect(player.sent).toEqual([{ positionSeconds: 30, watchedSeconds: 30 }]);
  });

  it('reports again one beat after the last report', async () => {
    const player = await playedFor(EVERY);
    await player.pass(EVERY);
    expect(player.sent.map((report) => report.watchedSeconds)).toEqual([30, 60]);
  });

  it('reports at once when the video pauses', async () => {
    const player = await playedFor(10);
    player.pause();
    expect(player.sent).toEqual([{ positionSeconds: 10, watchedSeconds: 10 }]);
  });

  it('reports nothing while paused once the server has it all', async () => {
    const player = await playedFor(10);
    player.pause();
    await player.answer(ok({ timeSpentSeconds: 10 }));
    await player.pass(600);
    expect(player.sent).toHaveLength(1);
  });

  it('starts the beat again when the video plays on', async () => {
    const player = await playedFor(10);
    player.pause();
    await player.answer(ok({ timeSpentSeconds: 10 }));
    await player.pass(600);
    player.play();
    await player.pass(EVERY);
    expect(player.sent.at(-1)).toEqual({ positionSeconds: 40, watchedSeconds: 40 });
  });

  it('never sends a figure outside what the server accepts', async () => {
    const player = setUp();
    player.video.positionSeconds = 90_000;
    player.video.watchedSeconds = -3;
    player.reporter.now();
    expect(player.sent).toEqual([{ positionSeconds: 86_400, watchedSeconds: 0 }]);
  });
});

describe('one report at a time', () => {
  it('holds a second report until the first is answered, then sends the latest figures', async () => {
    const player = setUp();
    player.reporter.wake();
    await player.pass(EVERY);
    await player.pass(5);
    player.pause();
    expect(player.sent).toHaveLength(1);
    await player.answer(ok({ timeSpentSeconds: 30 }));
    expect(player.sent.at(-1)).toEqual({ positionSeconds: 35, watchedSeconds: 35 });
    expect(player.sent).toHaveLength(2);
  });

  it('does not queue a second report that would say the same', async () => {
    const player = await playedFor(10);
    player.pause();
    player.reporter.now();
    await player.answer(ok({ timeSpentSeconds: 10 }));
    expect(player.sent).toHaveLength(1);
  });

  it('sends at once when the page is being left, even with a report in flight', async () => {
    const player = setUp();
    player.reporter.wake();
    await player.pass(EVERY);
    await player.pass(5);
    player.reporter.leaving();
    expect(player.sent.map((report) => report.watchedSeconds)).toEqual([30, 35]);
  });

  it('does not repeat the leaving report when hidden and page-hide come together', async () => {
    const player = await playedFor(10);
    player.reporter.leaving();
    player.reporter.leaving();
    expect(player.sent).toHaveLength(1);
  });
});

describe('what a player shows', () => {
  it('shows the server’s figures, never its own', async () => {
    const player = setUp();
    player.reporter.wake();
    await player.pass(EVERY);
    await player.answer(ok({ timeSpentSeconds: 12, progress: 0.25 }));
    expect(player.view()?.server).toMatchObject({ timeSpentSeconds: 12, progress: 0.25 });
  });

  it('keeps the answer that is further along when an older one arrives late', async () => {
    const player = setUp();
    player.reporter.wake();
    await player.pass(EVERY);
    player.reporter.leaving();
    player.video.watchedSeconds = 40;
    player.reporter.leaving();
    await player.answer(ok({ timeSpentSeconds: 40, progress: 0.4 }));
    await player.answer(ok({ timeSpentSeconds: 30, progress: 0.3 }));
    expect(player.view()?.server.progress).toBe(0.4);
  });

  it('hands the server’s total to the play-time count', async () => {
    const player = setUp();
    player.reporter.wake();
    await player.pass(EVERY);
    await player.answer(ok({ timeSpentSeconds: 300 }));
    expect(player.adopted).toEqual([300]);
  });
});

describe('completion arriving while the video still plays', () => {
  it('shows the completion the server recorded', async () => {
    const player = setUp();
    player.reporter.wake();
    await player.pass(EVERY);
    await player.answer(ok({ completedAt: DONE, progress: 1 }));
    expect(player.view()?.server.completedAt).toBe(DONE);
  });

  it('stops reporting from then on, whatever the player does', async () => {
    const player = setUp();
    player.reporter.wake();
    await player.pass(EVERY);
    await player.answer(ok({ completedAt: DONE, progress: 1 }));
    await player.pass(120);
    player.pause();
    player.reporter.leaving();
    expect(player.sent).toHaveLength(1);
  });

  it('reports nothing for an attempt that was complete at launch', async () => {
    const player = setUp(attemptProgress({ completedAt: DONE }));
    player.reporter.wake();
    await player.pass(120);
    expect(player.sent).toEqual([]);
  });
});

describe('offline and back', () => {
  it('says quietly that it is not saved yet and keeps the server’s last figures', async () => {
    const player = await playedFor(EVERY);
    await player.pass(EVERY);
    await player.answer(OFFLINE);
    expect(player.view()).toMatchObject({ retrying: true, stopped: null });
    expect(player.view()?.server.timeSpentSeconds).toBe(30);
  });

  it('tries again after 2, 4, 8, 16, then every 30 seconds', async () => {
    const player = setUp();
    player.video.playing = false;
    player.reporter.now();
    const waits: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await player.answer(OFFLINE);
      const before = player.sent.length;
      let waited = 0;
      while (player.sent.length === before) {
        await player.pass(1);
        waited += 1;
      }
      waits.push(waited);
    }
    expect(waits).toEqual([2, 4, 8, 16, 30, 30]);
  });

  it('sends the whole total once back, so no play time is lost or counted twice', async () => {
    const player = await playedFor(EVERY);
    await player.pass(EVERY);
    await player.answer(OFFLINE);
    await player.pass(2);
    expect(player.sent.at(-1)).toEqual({ positionSeconds: 62, watchedSeconds: 62 });
    await player.answer(ok({ timeSpentSeconds: 62 }));
    expect(player.view()).toMatchObject({ retrying: false });
  });

  it('tries at once when the browser says it is online again', async () => {
    const player = await playedFor(EVERY);
    await player.pass(EVERY);
    await player.answer(OFFLINE);
    await player.answer(OFFLINE);
    const before = player.sent.length;
    player.reporter.online();
    expect(player.sent).toHaveLength(before + 1);
  });

  it('sends nothing extra for a pause while it waits to try again', async () => {
    const player = await playedFor(EVERY);
    await player.pass(EVERY);
    await player.answer(OFFLINE);
    const before = player.sent.length;
    player.pause();
    player.play();
    player.pause();
    expect(player.sent).toHaveLength(before);
  });

  it.each([
    ['the API failing', 'internal', 500],
    ['a bad gateway', 'unexpected', 502],
    ['the sign-in server being down', 'auth_unavailable', 503],
    ['the API not answering', 'unreachable', 504],
    ['too many requests', 'unexpected', 429],
    ['a request that timed out', 'unexpected', 408],
  ])('treats %s the same way: quietly, then again', async (_name, code, status) => {
    const player = await playedFor(EVERY);
    await player.pass(EVERY);
    await player.answer(refused(code, status));
    expect(player.view()).toMatchObject({ retrying: true, stopped: null });
    await player.pass(2);
    expect(player.sent).toHaveLength(3);
  });
});

describe('the sign-in ending in the middle of a video', () => {
  it('stops and says so', async () => {
    const player = await playedFor(EVERY);
    await player.pass(EVERY);
    await player.answer(refused('unauthenticated', 401));
    expect(player.view()?.stopped).toEqual({ code: 'unauthenticated', requestId: null });
    await player.pass(300);
    expect(player.sent).toHaveLength(2);
  });

  it('sends the same attempt’s figures again once asked, losing nothing', async () => {
    const player = await playedFor(EVERY);
    await player.pass(EVERY);
    await player.answer(refused('unauthenticated', 401));
    player.video.playing = false;
    player.reporter.resume();
    expect(player.sent.at(-1)).toEqual({ positionSeconds: 60, watchedSeconds: 60 });
    await player.answer(ok({ timeSpentSeconds: 60 }));
    expect(player.view()).toMatchObject({ stopped: null, retrying: false });
  });
});

describe('an answer that ends the player', () => {
  it.each([
    ['the enrolment was removed', 'not_enrolled', 403],
    ['the course was taken offline', 'course_not_published', 409],
    ['the attempt is gone', 'not_found', 404],
    ['the course changed kind', 'conflict', 409],
    ['the course was launched again elsewhere', 'launch_superseded', 409],
    ['the account was turned off', 'deactivated', 403],
    ['the report was refused as wrong', 'validation_failed', 400],
    ['the report was too large', 'payload_too_large', 413],
    ['an answer nobody planned for', 'teapot', 418],
  ])('stops for good when %s', async (_name, code, status) => {
    const player = await playedFor(EVERY);
    await player.pass(EVERY);
    await player.answer(refused(code, status, 'req-5'));
    expect(player.view()?.stopped).toEqual({ code, requestId: 'req-5' });
    await player.pass(300);
    player.reporter.online();
    player.reporter.resume();
    player.reporter.leaving();
    expect(player.sent).toHaveLength(2);
  });
});

describe('play time the server has not credited yet', () => {
  it('is asked for again once that much real time has passed', async () => {
    const player = await playedFor(20);
    player.pause();
    await player.answer(ok({ timeSpentSeconds: 8 }));
    await player.pass(11);
    expect(player.sent).toHaveLength(1);
    await player.pass(1);
    expect(player.sent.at(-1)).toEqual({ positionSeconds: 20, watchedSeconds: 20 });
    expect(player.sent).toHaveLength(2);
  });

  it('is asked for even when it is a fraction of a second', async () => {
    const player = await playedFor(20);
    player.pause();
    await player.answer(ok({ timeSpentSeconds: 19.4 }));
    await player.pass(1);
    expect(player.sent).toHaveLength(2);
  });

  it('is left alone after two answers that add nothing', async () => {
    const player = await playedFor(20);
    player.pause();
    await player.answer(ok({ timeSpentSeconds: 8 }));
    await player.pass(12);
    await player.answer(ok({ timeSpentSeconds: 8 }));
    await player.pass(12);
    await player.answer(ok({ timeSpentSeconds: 8 }));
    await player.pass(600);
    expect(player.sent).toHaveLength(3);
  });

  it('is not asked for from a tab nobody is looking at', async () => {
    const player = await playedFor(20);
    player.video.visible = false;
    player.pause();
    await player.answer(ok({ timeSpentSeconds: 8 }));
    await player.pass(600);
    expect(player.sent).toHaveLength(1);
  });
});

describe('after the page is gone', () => {
  it('sends nothing more and shows nothing, even when a late answer arrives', async () => {
    const player = setUp();
    player.reporter.wake();
    await player.pass(EVERY);
    player.reporter.stop();
    await player.answer(ok({ timeSpentSeconds: 30 }));
    await player.pass(120);
    player.reporter.now();
    expect(player.sent).toHaveLength(1);
    expect(player.views).toEqual([]);
  });
});
