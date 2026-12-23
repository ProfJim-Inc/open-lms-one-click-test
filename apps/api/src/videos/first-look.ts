import { Transform, type TransformCallback } from 'node:stream';
import { ApiError } from '../errors.js';
import { SNIFF_BYTES, sniffContainer } from './probe/index.js';

const unsupported = () =>
  new ApiError(
    'unsupported_video',
    'This is not an MP4 or WebM video. Export it as MP4 (H.264) and upload that.',
  );

/** Holds back the first bytes of a file until they are seen to start a video, then lets all through. */
export function firstLook(): Transform {
  let held: Buffer | undefined = Buffer.alloc(0);
  const look = (final: boolean, chunk: Buffer | undefined, done: TransformCallback) => {
    if (held === undefined) {
      done(null, chunk);
      return;
    }
    held = chunk ? Buffer.concat([held, chunk]) : held;
    if (held.length < SNIFF_BYTES && !final) {
      done();
      return;
    }
    if (!sniffContainer(held)) {
      done(unsupported());
      return;
    }
    const start = held;
    held = undefined;
    done(null, start);
  };
  return new Transform({
    transform: (chunk: Buffer, _encoding, done) => look(false, chunk, done),
    flush: (done) => (held === undefined ? done() : look(true, undefined, done)),
  });
}
