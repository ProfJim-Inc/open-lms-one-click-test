import { unreadable, type ByteSource } from './source.js';

export interface Span {
  start: number;
  end: number;
}

/** An ISO-BMFF box: its type, and where in the file its payload starts and ends. */
export interface Box extends Span {
  type: string;
}

const MAX_BOXES = 10_000;

/** A box header: 8 bytes, 16 with a 64-bit size, and size 0 meaning "to the end". */
function boxAt(header: Buffer, at: number, limit: number): Box {
  if (header.length < 8) {
    throw unreadable('a box is cut short');
  }
  const size32 = header.readUInt32BE(0);
  let headerSize = 8;
  let size = size32 === 0 ? limit - at : size32;
  if (size32 === 1) {
    if (header.length < 16) {
      throw unreadable('a box is cut short');
    }
    size = Number(header.readBigUInt64BE(8));
    headerSize = 16;
  }
  if (size < headerSize || at + size > limit) {
    throw unreadable('a box has a size that does not fit');
  }
  return { type: header.toString('latin1', 4, 8), start: at + headerSize, end: at + size };
}

/** The boxes in a span one after the other, reading their headers and nothing in between. */
export async function* boxesIn(file: ByteSource, { start, end }: Span): AsyncGenerator<Box> {
  let seen = 0;
  for (let at = start; at < end;) {
    seen += 1;
    if (seen > MAX_BOXES) {
      throw unreadable('it has too many boxes');
    }
    const box = boxAt(await file.read(at, Math.min(16, end - at)), at, end);
    yield box;
    at = box.end;
  }
}

/** Follows a path of box types down from `parent`, taking the first of each. */
export async function childOf(
  file: ByteSource,
  parent: Span,
  ...path: string[]
): Promise<Box | undefined> {
  const [type, ...rest] = path;
  for await (const box of boxesIn(file, parent)) {
    if (box.type === type) {
      return rest.length === 0 ? box : childOf(file, box, ...rest);
    }
  }
  return undefined;
}

/** The payload of a box, or its first `most` bytes. */
export const payloadOf = (file: ByteSource, box: Span, most: number): Promise<Buffer> =>
  file.read(box.start, Math.min(most, box.end - box.start));
