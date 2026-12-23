import { type ByteRange } from '../storage/object-store.js';

/** How much of a file is sent before the learner's right to watch is checked again. */
export const STRETCH_BYTES = 8 * 1024 * 1024;

// One plain range with at least one of its two numbers.
const ONE_RANGE = /^bytes=(?!-$)(\d{0,15})-(\d{0,15})$/i;

function asked(first: string, last: string, size: number): ByteRange {
  if (first === '') {
    // "-500" is the last 500 bytes.
    return { start: Math.max(0, size - Number(last)), end: Number(last) === 0 ? -1 : size - 1 };
  }
  return { start: Number(first), end: last === '' ? size - 1 : Math.min(Number(last), size - 1) };
}

/**
 * The bytes to answer a `Range` header with. `whole` when there is none, when it is not one
 * plain range (which a server may ignore), or when it is not valid.
 *
 * A range with an end gets one stretch at most: Safari asks for the rest, and reads ahead several
 * times the video's size when it may. A range without an end gets all of it: WebKit on Linux takes
 * the end of a shorter answer for the end of the video.
 */
export function rangeFor(
  header: string | undefined,
  size: number,
): ByteRange | 'whole' | 'unsatisfiable' {
  const match = ONE_RANGE.exec((header ?? '').trim());
  if (!match) {
    return 'whole';
  }
  const [, first, last] = match;
  if (last !== '' && Number(first) > Number(last)) {
    return 'whole';
  }
  const { start, end } = asked(first, last, size);
  if (start > end || start >= size) {
    return 'unsatisfiable';
  }
  return { start, end: last === '' ? end : Math.min(end, start + STRETCH_BYTES - 1) };
}
