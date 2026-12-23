import { Transform, type TransformCallback } from 'node:stream';
import { LengthMismatch } from './object-store.js';

/**
 * Passes bytes through and fails as soon as there are more than `length`, or fewer at the end.
 * The last chunk waits until the source has ended without an error: a store that has every byte
 * it was told to expect keeps the object, even when the request is then called off.
 */
export function exactly(length: number): Transform {
  let seen = 0;
  let held: Buffer | undefined;
  return new Transform({
    transform(chunk: Buffer, _encoding, done: TransformCallback) {
      seen += chunk.length;
      if (seen > length) {
        done(new LengthMismatch(length, seen));
        return;
      }
      const ready = held;
      held = chunk;
      done(null, ready);
    },
    flush(done: TransformCallback) {
      if (seen !== length) {
        done(new LengthMismatch(length, seen));
        return;
      }
      done(null, held);
    },
  });
}
