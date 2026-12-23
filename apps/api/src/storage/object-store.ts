import { type Readable } from 'node:stream';

export interface PutOptions {
  /** Exact byte count of `body`. Stores refuse a body that turns out longer or shorter. */
  length: number;
  contentType: string;
}

/** A byte range of an object, both ends included, as in an HTTP `Range` header. */
export interface ByteRange {
  start: number;
  end: number;
}

export interface StoredObject {
  body: Readable;
  /** Bytes in `body`: the range's length when a range was asked for. */
  length: number;
  /** Bytes in the whole object. */
  totalLength: number;
  contentType: string;
  /** The range served, when one was asked for and the object is long enough. */
  range?: ByteRange;
}

/** Where uploaded files are kept. Keys are built by the caller from checked parts only. */
export interface ObjectStore {
  put(key: string, body: Readable, options: PutOptions): Promise<void>;
  /** Undefined when there is no such object. A range past the end is served from its start. */
  get(key: string, range?: ByteRange): Promise<StoredObject | undefined>;
  /** Removes every object whose key starts with `prefix`. Keys of other prefixes stay. */
  deletePrefix(prefix: string): Promise<void>;
}

/** A body that turned out longer or shorter than the length given to `put`. */
export class LengthMismatch extends Error {
  constructor(expected: number, actual: number) {
    super(`expected ${expected} bytes, got ${actual}`);
    this.name = 'LengthMismatch';
  }
}

/** The range that can be served from an object of `total` bytes, or undefined for all of it. */
export function servableRange(range: ByteRange | undefined, total: number): ByteRange | undefined {
  if (!range || range.start >= total || range.start > range.end) {
    return undefined;
  }
  return { start: range.start, end: Math.min(range.end, total - 1) };
}
