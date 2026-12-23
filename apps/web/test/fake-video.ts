import { vi } from 'vitest';

const UNLOADED = { currentTime: 0, paused: true, ended: false, readyState: 0 };

/** A video element the test moves by hand, as the browser's own player would. */
export function fakeVideo(duration = 720) {
  const video = document.createElement('video');
  const state = { ...UNLOADED, seeking: false, playbackRate: 1, duration };
  for (const key of Object.keys(state) as (keyof typeof state)[]) {
    const set = (value: never) => void (state[key] = value);
    Object.defineProperty(video, key, { get: () => state[key], set });
  }
  // A new address makes the browser forget everything about the last one.
  const addresses: string[] = [];
  Object.defineProperty(video, 'src', {
    get: () => addresses.at(-1) ?? '',
    set: (address: string) => {
      addresses.push(address);
      Object.assign(state, UNLOADED);
      state.playbackRate = video.defaultPlaybackRate;
    },
  });
  video.play = vi.fn(async () => {
    const started = state.paused;
    state.paused = false;
    if (started) {
      video.dispatchEvent(new Event('play'));
    }
  });
  video.pause = vi.fn(() => {
    state.paused = true;
  });
  video.load = vi.fn();
  const fire = (type: string) => video.dispatchEvent(new Event(type));
  // As Chrome does it: its own controls pause a broken video before the page hears of it.
  const breaks = () => {
    const played = !state.paused;
    state.paused = true;
    fire('error');
    if (played) {
      fire('pause');
    }
  };
  return { video, state, addresses, fire, breaks };
}
