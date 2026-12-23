import { describe, expect, it, vi } from 'vitest';
import { guardPlayback, takeOver, type TabChannel, type TabMessage } from '../takeover';

/** Tabs on one channel: what one posts, every other one hears. */
function tabs() {
  const listeners = new Map<string, Set<(message: TabMessage) => void>>();
  const posted: TabMessage[] = [];
  const timers: { at: number; run: () => void }[] = [];
  let now = 0;
  const channel = (tab: string): TabChannel => ({
    tab,
    post(type) {
      posted.push({ type, from: tab });
      for (const [other, handlers] of listeners) {
        if (other !== tab) {
          handlers.forEach((handler) => handler({ type, from: tab }));
        }
      }
    },
    listen(handler) {
      const handlers = listeners.get(tab) ?? new Set();
      listeners.set(tab, handlers.add(handler));
      return () => handlers.delete(handler);
    },
  });
  const later = (run: () => void, ms: number) => {
    const timer = { at: now + ms, run };
    timers.push(timer);
    return () => void timers.splice(timers.indexOf(timer), 1);
  };
  async function pass(ms: number) {
    now += ms;
    for (const timer of timers.filter((entry) => entry.at <= now)) {
      timers.splice(timers.indexOf(timer), 1);
      timer.run();
    }
    for (let turn = 0; turn < 5; turn += 1) {
      await Promise.resolve();
    }
  }
  return { channel, later, pass, posted };
}

const settled = (promise: Promise<void>) => {
  const state = { done: false };
  void promise.then(() => (state.done = true));
  return state;
};

describe('a tab about to launch a course', () => {
  it('goes ahead after a short wait when no other tab has the course playing', async () => {
    const world = tabs();
    const ready = settled(takeOver(world.channel('b'), world.later));
    await world.pass(249);
    expect(ready.done).toBe(false);
    await world.pass(1);
    expect(ready.done).toBe(true);
  });

  it('waits for a playing tab to save its time and let go', async () => {
    const world = tabs();
    let saved = () => {};
    guardPlayback(world.channel('a'), () => new Promise<void>((resolve) => (saved = resolve)));
    const ready = settled(takeOver(world.channel('b'), world.later));
    await world.pass(1000);
    expect(ready.done).toBe(false);
    saved();
    await world.pass(0);
    expect(ready.done).toBe(true);
  });

  it('outwaits a slow save, but not a tab that never lets go', async () => {
    const world = tabs();
    guardPlayback(world.channel('a'), () => new Promise<void>(() => {}));
    const ready = settled(takeOver(world.channel('b'), world.later));
    await world.pass(12_499);
    expect(ready.done).toBe(false);
    await world.pass(1);
    expect(ready.done).toBe(true);
  });
});

describe('a tab that is playing a course', () => {
  it('says it is busy at once, saves, then says it has let go', async () => {
    const world = tabs();
    const release = vi.fn(async () => {});
    guardPlayback(world.channel('a'), release);
    void takeOver(world.channel('b'), world.later);
    await world.pass(0);
    expect(release).toHaveBeenCalledTimes(1);
    expect(world.posted).toEqual([
      { type: 'taking', from: 'b' },
      { type: 'busy', from: 'a' },
      { type: 'released', from: 'a' },
    ]);
  });

  it('lets go even when saving fails', async () => {
    const world = tabs();
    guardPlayback(world.channel('a'), () => Promise.reject(new Error('offline')));
    const ready = settled(takeOver(world.channel('b'), world.later));
    await world.pass(0);
    expect(ready.done).toBe(true);
  });

  it('stops listening once its player is gone', async () => {
    const world = tabs();
    const release = vi.fn(async () => {});
    const stop = guardPlayback(world.channel('a'), release);
    stop();
    void takeOver(world.channel('b'), world.later);
    await world.pass(0);
    expect(release).not.toHaveBeenCalled();
  });
});
