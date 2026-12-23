import { Readable } from 'node:stream';
import {
  type ByteRange,
  LengthMismatch,
  type ObjectStore,
  type PutOptions,
  servableRange,
  type StoredObject,
} from './object-store.js';

interface Held {
  bytes: Buffer;
  contentType: string;
}

/** An object store in memory, for tests and for running without storage. */
export interface MemoryStore extends ObjectStore {
  readonly objects: ReadonlyMap<string, Held>;
}

async function readAll(body: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string));
  }
  return Buffer.concat(chunks);
}

export function memoryStore(): MemoryStore {
  const objects = new Map<string, Held>();
  return {
    objects,
    async put(key: string, body: Readable, options: PutOptions): Promise<void> {
      const bytes = await readAll(body);
      if (bytes.length !== options.length) {
        throw new LengthMismatch(options.length, bytes.length);
      }
      objects.set(key, { bytes, contentType: options.contentType });
    },
    get(key: string, asked?: ByteRange): Promise<StoredObject | undefined> {
      const held = objects.get(key);
      if (!held) {
        return Promise.resolve(undefined);
      }
      const range = servableRange(asked, held.bytes.length);
      const bytes = range ? held.bytes.subarray(range.start, range.end + 1) : held.bytes;
      return Promise.resolve({
        body: Readable.from([bytes]),
        length: bytes.length,
        totalLength: held.bytes.length,
        contentType: held.contentType,
        ...(range && { range }),
      });
    },
    deletePrefix(prefix: string): Promise<void> {
      for (const key of [...objects.keys()]) {
        if (key.startsWith(prefix)) {
          objects.delete(key);
        }
      }
      return Promise.resolve();
    },
  };
}
