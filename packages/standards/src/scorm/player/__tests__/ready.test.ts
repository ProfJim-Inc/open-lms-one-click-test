import { expect, it } from 'vitest';
import { type PlayerEvent } from '../answers.js';
import { readyUnlessSaid } from '../ready.js';
import { Sender } from '../sender.js';

function opened() {
  const heard: PlayerEvent[] = [];
  const { saving, ready } = readyUnlessSaid((event) => void heard.push(event));
  const sender = new Sender({
    page: 1,
    post: () => Promise.resolve({ status: 200, applied: 1 }),
    notify: saving,
    wait: () => Promise.resolve(),
  });
  return { heard, ready, sender };
}

it('says that the content is there', () => {
  const { heard, ready } = opened();
  ready();
  expect(heard).toEqual([{ event: 'ready' }]);
});

it('leaves the last word to content that could not save while it was loading', () => {
  const { heard, ready, sender } = opened();
  sender.hold();
  ready();
  expect(heard).toEqual([{ event: 'stopped', reason: 'too_large' }]);
});
