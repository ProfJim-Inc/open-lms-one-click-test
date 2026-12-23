import { expect, it } from 'vitest';
import { videoLimits } from '../settings.js';

it('takes 20 GiB unless the install says otherwise', () => {
  expect(videoLimits().maxBytes).toBe(20 * 1024 ** 3);
  expect(videoLimits({ VIDEO_MAX_BYTES: '' }).maxBytes).toBe(20 * 1024 ** 3);
  expect(videoLimits({ VIDEO_MAX_BYTES: '1000' }).maxBytes).toBe(1000);
});

// One byte more than 10,000 parts of 8 MiB, which is all S3 takes.
it.each(['0', '-1', '1.5', '20GB', String(8 * 1024 ** 2 * 10_000 + 1)])(
  'refuses to start with %s',
  (VIDEO_MAX_BYTES) => {
    expect(() => videoLimits({ VIDEO_MAX_BYTES })).toThrow('VIDEO_MAX_BYTES must be');
  },
);
