/** A file read by ranges, with a budget so a crafted file cannot make the API read forever. */
export interface ByteSource {
  readonly size: number;
  read(offset: number, length: number): Promise<Buffer>;
}

export class Refused extends Error {
  constructor(
    readonly reason: 'not_a_video' | 'codec' | 'duration' | 'too_long' | 'unreadable',
    message: string,
  ) {
    super(message);
  }
}

export const unreadable = (why: string): Refused =>
  new Refused('unreadable', `The file could not be read as a video (${why})`);

const BLOCK_BYTES = 64 * 1024;
/** Every block is a request to storage. A real file needs a few dozen. */
const MAX_BLOCKS = 1000;

/**
 * Reads the file in blocks and keeps only the last one, since headers sit next to each other.
 * So however large a header is said to be, little of it is ever in memory.
 */
export function inBlocks(file: ByteSource, maxBlocks = MAX_BLOCKS): ByteSource {
  let left = maxBlocks;
  let block: { start: number; bytes: Buffer } = { start: 0, bytes: Buffer.alloc(0) };
  const load = async (start: number, length: number) => {
    left -= 1;
    if (left < 0) {
      throw unreadable('it asks for more reading than any video needs');
    }
    const wanted = Math.min(Math.max(length, BLOCK_BYTES), file.size - start);
    const bytes = await file.read(start, wanted);
    if (bytes.length !== wanted) {
      throw unreadable('storage gave back fewer bytes than asked');
    }
    block = { start, bytes };
  };
  return {
    size: file.size,
    async read(offset, length) {
      if (offset < 0 || length < 0 || offset + length > file.size) {
        throw unreadable('a part of it points past its end');
      }
      if (offset < block.start || offset + length > block.start + block.bytes.length) {
        await load(offset, length);
      }
      return block.bytes.subarray(offset - block.start, offset - block.start + length);
    },
  };
}
