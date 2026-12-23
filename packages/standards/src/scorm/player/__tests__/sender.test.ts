import { describe, expect, it } from 'vitest';
import { type PlayerEvent } from '../answers.js';
import { type Answer, Sender } from '../sender.js';

interface Sent {
  page: number;
  from: number;
  calls: { element: string; value: string }[];
  end: 'commit' | 'finish';
  leaving: boolean;
}

/** A server that keeps count as the real one does; `answers` come first, one per request. */
function player(answers: (Answer | 'unreachable')[] = []) {
  const sent: Sent[] = [];
  const events: PlayerEvent[] = [];
  const waits: number[] = [];
  let has = 0;
  let leavingBytes = 0;
  const sender = new Sender({
    page: 3,
    notify: (event) => void events.push(event),
    wait: (milliseconds) => {
      waits.push(milliseconds);
      return Promise.resolve();
    },
    post: async (body, { leaving }) => {
      // As a browser does: 64 KiB of such requests on their way at a time, or the call fails.
      if (leaving && leavingBytes + body.length > 65_536) {
        throw new TypeError('failed to fetch');
      }
      const commit = { ...(JSON.parse(body) as Omit<Sent, 'leaving'>), leaving };
      sent.push(commit);
      const answer = answers.shift();
      leavingBytes += leaving ? body.length : 0;
      await Promise.resolve();
      leavingBytes -= leaving ? body.length : 0;
      if (answer === 'unreachable') {
        throw new TypeError('failed to fetch');
      }
      if (answer) {
        return answer;
      }
      has = Math.max(has, commit.from + commit.calls.length);
      return { status: 200, applied: has, finished: commit.end === 'finish' };
    },
  });
  const add = (...values: string[]) =>
    values.forEach((value) => sender.add({ element: 'cmi.location', value }));
  return { sender, sent, events, waits, add };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 5));
const valuesOf = ({ calls }: Sent) => calls.map((call) => call.value);

describe('sending what the content set', () => {
  it('sends each call once, counted from the start of the session', async () => {
    const p = player();
    p.add('a', 'b');
    p.sender.commit(false);
    await settled();
    p.add('c');
    p.sender.commit(false);
    await settled();
    expect(p.sent.map((s) => [s.from, valuesOf(s), s.end])).toEqual([
      [0, ['a', 'b'], 'commit'],
      [2, ['c'], 'commit'],
    ]);
    expect(p.events).toEqual([{ event: 'saved' }, { event: 'saved' }]);
    expect(p.sent.map((s) => s.page)).toEqual([3, 3]);
  });

  it('sends one request at a time, and what came meanwhile after it', async () => {
    const p = player();
    p.add('a');
    p.sender.commit(false);
    p.add('b');
    p.sender.commit(false);
    expect(p.sent).toHaveLength(1);
    await settled();
    expect(p.sent.map(valuesOf)).toEqual([['a'], ['b']]);
  });

  it('finishes with the last call only, once, and sends nothing after', async () => {
    const p = player();
    p.add(...Array.from({ length: 4001 }, (_, index) => String(index)));
    p.sender.commit(true);
    await settled();
    await p.sender.flush();
    expect(p.sent.map((s) => [s.calls.length, s.end])).toEqual([
      [4000, 'commit'],
      [1, 'finish'],
    ]);
    expect(p.events.at(-1)).toEqual({ event: 'finished' });
  });

  it('splits what is larger than the server takes', async () => {
    const p = player();
    p.add(...Array.from({ length: 20 }, () => 'é'.repeat(64_000)));
    p.sender.commit(false);
    await settled();
    expect(p.sent.length).toBeGreaterThan(1);
    p.sent.forEach((s) => expect(Buffer.byteLength(JSON.stringify(s))).toBeLessThan(1_000_000));
    expect(p.sent.flatMap(valuesOf)).toHaveLength(20);
  });
});

describe('a server that does not answer', () => {
  it('is asked again with the same calls, more slowly, and the player is told once', async () => {
    const p = player(['unreachable', { status: 502 }, 'unreachable', { status: 429 }]);
    p.add('a');
    p.sender.commit(false);
    await settled();
    expect(p.sent.map(valuesOf)).toEqual([['a'], ['a'], ['a'], ['a'], ['a']]);
    expect(p.waits).toEqual([1_000, 2_000, 5_000, 15_000]);
    expect(p.events).toEqual([{ event: 'stopped', reason: 'offline' }, { event: 'saved' }]);
  });
});

describe('a server that refuses', () => {
  it.each([
    [409, 'launch_superseded', 'superseded'],
    [409, 'conflict', 'ended'],
    [403, 'not_enrolled', 'not_allowed'],
    [404, 'not_found', 'not_allowed'],
    [400, 'validation_failed', 'refused'],
  ])('with %i %s stops the player for good and tells the content', async (status, code, reason) => {
    const p = player([{ status, code }]);
    p.add('a');
    p.sender.commit(false);
    await settled();
    expect(p.events).toEqual([{ event: 'stopped', reason }]);
    p.add('b');
    expect(() => p.sender.commit(false)).toThrow(reason);
    p.sender.leave(true);
    await p.sender.flush();
    expect(p.sent).toHaveLength(1);
  });
});

describe('content that keeps more than is stored', () => {
  const TOO_LARGE = { event: 'stopped', reason: 'too_large' };

  it('still has what it committed before sent, and the rest once a commit fits', async () => {
    const p = player(['unreachable']);
    p.add('a');
    p.sender.commit(false);
    p.add('large');
    p.sender.hold();
    await settled();
    await p.sender.flush();
    expect(p.sent.map(valuesOf)).toEqual([['a'], ['a']]);
    p.add('small');
    p.sender.commit(false);
    await settled();
    expect(p.sent.at(-1)).toMatchObject({ from: 1 });
    expect(p.sent.map(valuesOf).at(-1)).toEqual(['large', 'small']);
    expect(p.events).toEqual([TOO_LARGE, { event: 'saved' }, { event: 'saved' }]);
  });

  it('loses nothing it committed when the server refuses what it set after that', async () => {
    const p = player(['unreachable', { status: 413, code: 'payload_too_large' }]);
    p.add('a');
    p.sender.commit(false);
    p.add('large');
    await settled();
    await p.sender.flush();
    expect(p.sent.map(valuesOf)).toEqual([['a'], ['a', 'large'], ['a']]);
    expect(p.events).toEqual([TOO_LARGE, { event: 'saved' }]);
  });

  it('is asked for no more than once when even that is too much, and can go on', async () => {
    const p = player([{ status: 413, code: 'payload_too_large' }]);
    p.add('a');
    p.sender.commit(false);
    await settled();
    await p.sender.flush();
    expect(p.sent).toHaveLength(1);
    p.sender.commit(false);
    await settled();
    expect(p.events).toEqual([TOO_LARGE, { event: 'saved' }]);
  });

  it('stops for good when not even the end of its session is taken', async () => {
    const refusal = { status: 413, code: 'payload_too_large' };
    const p = player([refusal, refusal]);
    p.add('a');
    p.sender.commit(true);
    await settled();
    expect(p.sent.map((s) => [valuesOf(s), s.end])).toEqual([
      [['a'], 'finish'],
      [[], 'finish'],
    ]);
    expect(p.events).toEqual([TOO_LARGE, { event: 'stopped', reason: 'refused' }]);
  });
});

describe('a page that is going away', () => {
  it('sends all that is not confirmed at once, whatever is already on its way', async () => {
    const p = player();
    p.add('a');
    p.sender.commit(false);
    p.add('b');
    p.sender.leave(true);
    expect(p.sent.map((s) => [s.from, valuesOf(s), s.leaving])).toEqual([
      [0, ['a'], false],
      [0, ['a', 'b'], true],
    ]);
    // The content's own last words come after the page's.
    p.sender.commit(true);
    expect(p.sent.at(-1)).toMatchObject({ from: 0, end: 'finish', leaving: true });
    await settled();
    expect(p.events.filter(({ event }) => event === 'finished')).toHaveLength(1);
  });

  it('stays on its way out when it is told that it is hidden after that', () => {
    const p = player();
    p.sender.leave(true);
    p.sender.leave(false);
    p.add('last');
    p.sender.commit(true);
    expect(p.sent.map((s) => [valuesOf(s), s.end, s.leaving])).toEqual([
      [['last'], 'finish', true],
    ]);
  });

  it('sends what a closing page surely may, then tries the rest, and finishes only with all', () => {
    const p = player();
    p.add('x'.repeat(40_000), 'y'.repeat(40_000));
    p.sender.commit(true);
    p.sent.length = 0;
    p.sender.leave(true);
    expect(p.sent.map((s) => [s.calls.length, s.end, s.leaving])).toEqual([
      [1, 'commit', true],
      [2, 'finish', false],
    ]);
  });

  it('does not ask for nothing when even the first call is too large to be sure of', () => {
    const p = player();
    p.add('x'.repeat(64_000));
    p.sender.leave(true);
    expect(p.sent.map((s) => [s.calls.length, s.leaving])).toEqual([[1, false]]);
  });

  it('still sends the end when what is on its way leaves no room for it', async () => {
    const p = player();
    p.add('x'.repeat(40_000));
    p.sender.leave(true);
    p.add('last');
    p.sender.commit(true);
    expect(p.sent.at(-1)).toMatchObject({ from: 0, end: 'finish', leaving: false });
    expect(p.sent.at(-1)?.calls).toHaveLength(2);
    await settled();
    expect(p.events.at(-1)).toEqual({ event: 'finished' });
  });

  it('goes on as before when it comes back', async () => {
    const p = player(['unreachable']);
    p.add('a');
    p.sender.leave(true);
    await settled();
    p.sender.comeBack();
    p.add('b');
    p.sender.commit(false);
    await settled();
    // Refused as a last word, so it was sent again the ordinary way.
    expect(p.sent.map((s) => [valuesOf(s), s.leaving])).toEqual([
      [['a'], true],
      [['a'], false],
      [['b'], false],
    ]);
    expect(p.events).toEqual([{ event: 'saved' }, { event: 'saved' }]);
  });
});
