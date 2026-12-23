import { type ByteRange } from '../../storage/object-store.js';

const ONE_RANGE = /^bytes=(\d{0,15})-(\d{0,15})$/;

function clip(start: number, last: number, size: number): ByteRange | 'unsatisfiable' {
  const end = Math.min(last, size - 1);
  return start > end ? 'unsatisfiable' : { start, end };
}

/**
 * The part of a file a `Range` header asks for, `unsatisfiable` when the file has no such part,
 * or undefined to send all of it: no header, or a form that need not be served in parts.
 */
export function rangeOf(
  header: string | undefined,
  size: number,
): ByteRange | 'unsatisfiable' | undefined {
  const [, first, last] = ONE_RANGE.exec(header ?? '') ?? [];
  if (first === undefined || first + last === '') {
    return undefined;
  }
  // "-500" is the last 500 bytes.
  if (first === '') {
    return clip(Math.max(0, size - Number(last)), size - 1, size);
  }
  if (last === '') {
    return clip(Number(first), size - 1, size);
  }
  return Number(last) < Number(first) ? undefined : clip(Number(first), Number(last), size);
}
