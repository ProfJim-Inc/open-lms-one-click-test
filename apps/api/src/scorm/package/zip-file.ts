import { type FileHandle } from 'node:fs/promises';
import yauzl, { type ZipFile } from 'yauzl';

type ReadDone = (err: Error | null, bytesRead?: number) => void;

const LOCAL_HEADER_BYTES = 30;
const LOCAL_SIGNATURE = 0x04034b50;

/**
 * Reads the archive for the zip library. A damaged archive can name any 64-bit position; here
 * that is an ordinary error, where the library's own reader throws outside every promise.
 */
class BoundedReader extends yauzl.RandomAccessReader {
  constructor(
    private readonly handle: FileHandle,
    private readonly size: number,
  ) {
    super();
  }

  override read(
    buffer: Buffer,
    offset: number,
    length: number,
    position: number,
    callback: ReadDone,
  ): void {
    if (!Number.isSafeInteger(position) || position < 0 || position + length > this.size) {
      setImmediate(callback, new Error('a position outside the archive'));
      return;
    }
    this.handle.read(buffer, offset, length, position).then(
      ({ bytesRead }) => setImmediate(callback, null, bytesRead),
      (err: Error) => setImmediate(callback, err),
    );
  }
}

/** The archive's directory. The caller keeps the handle, and closes it. */
export async function openDirectory(handle: FileHandle): Promise<ZipFile> {
  const { size } = await handle.stat();
  return yauzl.fromRandomAccessReaderPromise(new BoundedReader(handle, size), size, {
    autoClose: false,
    lazyEntries: true,
    // Names are decoded and checked by this server, with rules stricter than the library's.
    decodeStrings: false,
    validateEntrySizes: true,
  });
}

/** Where an entry's bytes start, by the lengths in its own local header. */
export async function dataStartOf(
  handle: FileHandle,
  archiveSize: number,
  headerOffset: number,
  packedSize: number,
): Promise<number> {
  const header = Buffer.alloc(LOCAL_HEADER_BYTES);
  if (headerOffset + LOCAL_HEADER_BYTES > archiveSize) {
    throw new Error('an entry outside the archive');
  }
  await handle.read(header, 0, LOCAL_HEADER_BYTES, headerOffset);
  if (header.readUInt32LE(0) !== LOCAL_SIGNATURE) {
    throw new Error('an entry without a local header');
  }
  const start =
    headerOffset + LOCAL_HEADER_BYTES + header.readUInt16LE(26) + header.readUInt16LE(28);
  if (start + packedSize > archiveSize) {
    throw new Error('an entry that runs past the archive');
  }
  return start;
}
