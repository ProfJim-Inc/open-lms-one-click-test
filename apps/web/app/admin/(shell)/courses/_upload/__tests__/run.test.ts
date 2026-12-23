// @vitest-environment node
import type { VideoUpload } from '@open-lms/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { Course } from '../../../../../_api/course-shape';
import { aVideo } from '../../../../../../test/courses';
import type { Answer, UploadApi } from '../api';
import { missingParts, runUpload, type Progress, type RunOptions } from '../run';

const UPLOAD: VideoUpload = {
  uploadId: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11',
  courseId: '22222222-2222-4222-8222-222222222201',
  fileName: 'talk.mp4',
  byteSize: 23,
  partSize: 5,
  partCount: 5,
  receivedParts: [],
  state: 'uploading',
  expiresAt: '2026-12-23T10:00:00.000Z',
};
const FILE = new Blob(['abcdefghijklmnopqrstuvw']);
const DONE: Answer<Course> = { ok: true, data: aVideo() };
const no = (code: string) => ({ ok: false, code }) as const;
const yes = { ok: true, data: null } as const;

function setUp(over: Partial<UploadApi> = {}, upload: Partial<VideoUpload> = {}) {
  const sent: [number, string][] = [];
  const seen: Progress[] = [];
  const waits: number[] = [];
  const leave = new AbortController();
  const api: UploadApi = {
    read: vi.fn(async () => ({ ok: true, data: { ...UPLOAD, ...upload } }) as const),
    complete: vi.fn(async () => DONE),
    send: async ({ partNumber, bytes }, onSent) => {
      onSent(bytes.size);
      sent.push([partNumber, await bytes.text()]);
      return yes;
    },
    ...over,
  };
  const options: RunOptions = {
    upload: { ...UPLOAD, ...upload },
    file: FILE,
    api,
    wait: async (ms) => {
      waits.push(ms);
      await Promise.resolve();
    },
    onProgress: (progress) => seen.push(progress),
    signal: leave.signal,
  };
  return { api, sent, seen, waits, leave, run: () => runUpload(options) };
}

/** Answers each part with the listed answers in turn, then takes it. */
function answering(first: Record<number, Answer<null>[]>) {
  const taken: number[] = [];
  const send: UploadApi['send'] = async ({ partNumber }) => {
    const next = first[partNumber]?.shift() ?? yes;
    if (next.ok) {
      taken.push(partNumber);
    }
    return next;
  };
  return { send, taken };
}

describe('sending a file', () => {
  it('sends every part once, cut in the right places, the last one shorter', async () => {
    const { sent, run } = setUp();
    expect(await run()).toEqual({ kind: 'done', course: DONE.ok ? DONE.data : null });
    expect(sent.sort(([a], [b]) => a - b)).toEqual([
      [1, 'abcde'],
      [2, 'fghij'],
      [3, 'klmno'],
      [4, 'pqrst'],
      [5, 'uvw'],
    ]);
  });

  it('never has more than three parts on their way', async () => {
    let now = 0;
    let most = 0;
    const { run } = setUp({
      send: async () => {
        now += 1;
        most = Math.max(most, now);
        await new Promise((later) => setTimeout(later, 1));
        now -= 1;
        return yes;
      },
    });
    await run();
    expect(most).toBe(3);
  });

  it('counts up to the whole file, then says it is being checked', async () => {
    const { seen, run } = setUp();
    await run();
    expect(seen[0]).toMatchObject({ phase: 'sending', sentBytes: 0, totalBytes: 23 });
    expect(seen.at(-1)).toEqual({
      phase: 'checking',
      sentBytes: 23,
      totalBytes: 23,
      waiting: null,
    });
    expect(Math.max(...seen.map(({ sentBytes }) => sentBytes))).toBe(23);
  });
});

describe('carrying on with an upload', () => {
  it('sends only the parts that are missing, and starts the count from what is there', async () => {
    const { sent, seen, run } = setUp({}, { receivedParts: [1, 2, 4] });
    await run();
    expect(sent.map(([part]) => part).sort()).toEqual([3, 5]);
    expect(seen[0]?.sentBytes).toBe(15);
  });

  it('only has the file checked when every part is there', async () => {
    const { sent, api, run } = setUp({}, { receivedParts: [1, 2, 3, 4, 5] });
    expect((await run()).kind).toBe('done');
    expect(sent).toEqual([]);
    expect(api.complete).toHaveBeenCalledTimes(1);
  });

  it('knows which parts are missing', () => {
    expect(missingParts({ ...UPLOAD, receivedParts: [5, 1] })).toEqual([2, 3, 4]);
  });
});

describe('a connection that comes and goes', () => {
  it('tries a lost part again until it is there, waiting longer each time, up to half a minute', async () => {
    const lost = Array.from({ length: 8 }, () => no('unreachable'));
    const { send, taken } = answering({ 2: lost });
    const { waits, seen, run } = setUp({ send });
    expect((await run()).kind).toBe('done');
    expect(taken.sort()).toEqual([1, 2, 3, 4, 5]);
    expect(waits).toEqual([1000, 2000, 4000, 8000, 16_000, 30_000, 30_000, 30_000]);
    expect(seen.some(({ waiting }) => waiting === 'offline')).toBe(true);
  });

  it('does not count the lost part of a part as sent', async () => {
    let first = true;
    const { seen, run } = setUp(
      {
        send: async (_part, onSent) => {
          onSent(3);
          const answer = first ? no('unreachable') : yes;
          first = false;
          return answer;
        },
      },
      { receivedParts: [1, 2, 3, 4] },
    );
    await run();
    expect(seen.map(({ sentBytes }) => sentBytes)).toEqual([20, 23, 20, 23, 23, 23]);
  });

  it.each([
    ['storage_unavailable', 'storage'],
    ['internal', 'server'],
    ['auth_unavailable', 'server'],
    ['unexpected', 'server'],
  ])('waits out %s, and says it is the %s', async (code, why) => {
    const { send } = answering({ 1: [no(code)] });
    const { seen, run } = setUp({ send });
    expect((await run()).kind).toBe('done');
    expect(new Set(seen.map(({ waiting }) => waiting))).toEqual(new Set([null, why]));
  });

  it('finds out when the upload has gone meanwhile, instead of trying for ever', async () => {
    const send = async () => no('unreachable');
    const gone = async () => no('not_found');
    const { run } = setUp({ send, read: gone, complete: gone });
    expect(await run()).toEqual({ kind: 'stopped', code: 'not_found' });
  });
});

describe('something in front of the LMS that refuses', () => {
  const times = (count: number) => Array.from({ length: count }, () => no('blocked'));
  const allThere = { receivedParts: [1, 2, 3, 4, 5] };

  it('is tried a few times, as a restart can look like that too', async () => {
    const { send } = answering({ 2: times(4) });
    const { waits, run } = setUp({ send });
    expect((await run()).kind).toBe('done');
    expect(waits).toEqual([1000, 2000, 4000, 8000]);
  });

  it('is not tried for ever', async () => {
    const { send } = answering({ 2: times(5) });
    const { api, run } = setUp({ send });
    expect(await run()).toEqual({ kind: 'stopped', code: 'blocked' });
    expect(api.complete).not.toHaveBeenCalled();
  });

  it('is counted from the last other answer, so a long outage before it does not matter', async () => {
    const down = Array.from({ length: 9 }, () => no('unreachable'));
    const { send } = answering({ 2: [...down, ...times(4)] });
    expect((await setUp({ send }).run()).kind).toBe('done');
  });

  it.each([
    [4, 'done'],
    [5, 'stopped'],
  ])('ends the check of the file after %i times: %s', async (count, kind) => {
    const answers = times(count);
    const complete = async () => answers.shift() ?? DONE;
    expect((await setUp({ complete }, allThere).run()).kind).toBe(kind);
  });

  // Without an end these get a course after a while, so that a fault cannot hang the tests.
  const inTurn = <T>(answers: T[], last: T) => vi.fn(async () => answers.shift() ?? last);
  const rounds = <T>(count: number, ...round: T[]) =>
    Array.from({ length: count }, () => round).flat();

  it.each([
    ['blocked', 4, 'done'],
    ['blocked', 9, 'stopped'],
    ['unreachable', 9, 'done'],
  ])('lets "%s" hide the state of the upload %i times: %s', async (code, count, kind) => {
    const complete = inTurn<Answer<Course>>(rounds(count, no('conflict')), DONE);
    const { waits, run } = setUp({ complete, read: async () => no(code) }, allThere);
    expect((await run()).kind).toBe(kind);
    expect(waits).toHaveLength(Math.min(count, code === 'blocked' ? 4 : count));
  });

  it.each([
    ['blocked', 4, 'done'],
    ['blocked', 9, 'stopped'],
    ['unreachable', 9, 'done'],
  ])('lets "%s" hide what became of the upload %i times: %s', async (code, count, kind) => {
    const complete = inTurn<Answer<Course>>(rounds(count, no('conflict'), no(code)), DONE);
    const { run } = setUp({ complete, read: async () => no('not_found') }, allThere);
    expect((await run()).kind).toBe(kind);
  });

  it('is counted anew once the LMS said that it is still checking', async () => {
    const checking = { ok: true, data: { ...UPLOAD, ...allThere, state: 'completing' } } as const;
    const read = inTurn<Answer<VideoUpload>>([...times(4), checking, ...times(4)], checking);
    const complete = inTurn<Answer<Course>>(rounds(9, no('conflict')), DONE);
    expect((await setUp({ complete, read }, allThere).run()).kind).toBe('done');
  });
});

describe('an upload that cannot go on', () => {
  it.each(['unsupported_video', 'over_limit', 'unauthenticated', 'forbidden', 'file_unreadable'])(
    'stops at %s, without asking for the file to be checked',
    async (code) => {
      const { send } = answering({ 1: [no(code)] });
      const { api, run } = setUp({ send });
      expect(await run()).toEqual({ kind: 'stopped', code });
      expect(api.complete).not.toHaveBeenCalled();
    },
  );

  it('stops the other parts too', async () => {
    const aborted: number[] = [];
    const { run } = setUp({
      send: ({ partNumber }, _onSent, signal) =>
        partNumber === 1
          ? Promise.resolve(no('unsupported_video'))
          : new Promise((resolve) =>
              signal.addEventListener('abort', () => {
                aborted.push(partNumber);
                resolve(no('unreachable'));
              }),
            ),
    });
    await run();
    expect(aborted).toEqual([2, 3]);
  });

  it('ends at once when asked to, and sends nothing more', async () => {
    const parts: number[] = [];
    const { leave, api, run } = setUp({
      send: async ({ partNumber }) => {
        parts.push(partNumber);
        leave.abort();
        return yes;
      },
    });
    expect(await run()).toEqual({ kind: 'left' });
    expect(parts.length).toBeLessThanOrEqual(3);
    expect(api.complete).not.toHaveBeenCalled();
  });
});

describe('an upload that another browser sent as well', () => {
  const gone = async () => no('not_found');

  it('is done when the other one finished it', async () => {
    const { api, run } = setUp({ send: gone });
    expect((await run()).kind).toBe('done');
    expect(api.complete).toHaveBeenCalledTimes(1);
  });

  it('is waited for while the file of the other one is being checked', async () => {
    const answers: Answer<Course>[] = [no('conflict'), DONE];
    const { waits, run } = setUp(
      { send: gone, complete: async () => answers.shift() ?? DONE },
      { state: 'completing' },
    );
    expect((await run()).kind).toBe('done');
    expect(waits).toEqual([3000]);
  });

  it('is gone when it was canceled there', async () => {
    const { run } = setUp({ send: gone, complete: gone });
    expect(await run()).toEqual({ kind: 'stopped', code: 'not_found' });
  });
});

describe('having the file checked', () => {
  const allThere = { receivedParts: [1, 2, 3, 4, 5] };
  const completing = (...answers: Answer<Course>[]) => vi.fn(async () => answers.shift() ?? DONE);

  it('asks again after a lost answer', async () => {
    const complete = completing(no('unreachable'), no('unreachable'));
    const { run } = setUp({ complete }, allThere);
    expect((await run()).kind).toBe('done');
    expect(complete).toHaveBeenCalledTimes(3);
  });

  it('waits while it is still being checked', async () => {
    const complete = completing(no('conflict'), no('conflict'));
    const read: UploadApi['read'] = async () =>
      ({ ok: true, data: { ...UPLOAD, ...allThere, state: 'completing' } }) as const;
    const { waits, run } = setUp({ complete, read }, allThere);
    expect((await run()).kind).toBe('done');
    expect(waits).toEqual([3000, 3000]);
  });

  it('sends what turns out to be missing', async () => {
    const complete = completing(no('conflict'));
    const read: UploadApi['read'] = async () => ({
      ok: true,
      data: { ...UPLOAD, receivedParts: [1, 2, 3, 5] },
    });
    const { sent, run } = setUp({ complete, read }, allThere);
    expect((await run()).kind).toBe('done');
    expect(sent).toEqual([[4, 'pqrst']]);
  });

  it('stops when nothing is missing and it is still refused', async () => {
    const complete = completing(no('conflict'));
    const { run } = setUp({ complete }, allThere);
    expect(await run()).toEqual({ kind: 'stopped', code: 'conflict' });
  });

  it('takes the course when the upload was finished by an answer that got lost', async () => {
    const complete = completing(no('conflict'));
    const { run } = setUp({ complete, read: async () => no('not_found') }, allThere);
    expect((await run()).kind).toBe('done');
  });

  it('stops when parts are missing and the course is gone, instead of asking for ever', async () => {
    const complete = vi.fn(async () => no('conflict'));
    const { waits, run } = setUp({ complete, read: async () => no('not_found') }, allThere);
    expect(await run()).toEqual({ kind: 'stopped', code: 'not_found' });
    expect([complete.mock.calls.length, waits]).toEqual([2, []]);
  });

  it('waits out a lost answer to that second question too', async () => {
    const complete = completing(no('conflict'), no('unreachable'));
    const { waits, run } = setUp({ complete, read: async () => no('not_found') }, allThere);
    expect((await run()).kind).toBe('done');
    expect(waits).toEqual([3000]);
  });

  it('stops at a file that is not a video we play', async () => {
    const { run } = setUp({ complete: completing(no('video_unreadable')) }, allThere);
    expect(await run()).toEqual({ kind: 'stopped', code: 'video_unreadable' });
  });
});
