import { expect, it } from 'vitest';
import { type Shows, untilShown } from '../until-shown.js';

const LESSON = 'https://content.example.test/s/launch/f/index.html';

/** How often it looked again while the frame showed these, one after another. */
async function looks(...pages: Shows['contentDocument'][]): Promise<number> {
  let looked = 0;
  const frame = {
    get contentDocument() {
      return pages[looked];
    },
  };
  await untilShown(frame, () => {
    looked += 1;
    return Promise.resolve();
  });
  return looked;
}

it('waits through the empty page and the lesson’s first lines, not for its last picture', async () => {
  expect(
    await looks(
      { URL: 'about:blank', readyState: 'complete' },
      { URL: LESSON, readyState: 'loading' },
      { URL: LESSON, readyState: 'interactive' },
    ),
  ).toBe(2);
});

it('takes a page it may not read for one that has arrived', async () => {
  expect(await looks({ URL: 'about:blank', readyState: 'complete' }, null)).toBe(1);
});
