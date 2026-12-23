import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { exactly } from './counted.js';
import { memoryStore } from './memory-store.js';
import { type MultipartStore } from './multipart-store.js';
import { type ObjectStore } from './object-store.js';

interface Open {
  key: string;
  startedAt: Date;
  parts: Map<number, Buffer>;
}

/** The large-file store in memory, for tests, over the same objects as `memoryStore`. */
export interface MemoryMediaStore extends ObjectStore, MultipartStore {
  readonly uploads: Map<string, Open>;
  readonly keys: () => string[];
}

type Objects = Map<string, { bytes: Buffer; contentType: string }>;
type Uploads = Map<string, Open>;

function receiving(uploads: Uploads): Pick<MultipartStore, 'start' | 'putPart' | 'parts'> {
  return {
    start(key) {
      const uploadId = randomUUID();
      uploads.set(uploadId, { key, startedAt: new Date(), parts: new Map() });
      return Promise.resolve(uploadId);
    },
    async putPart(_key, uploadId, partNumber, { body, length }) {
      const chunks: Buffer[] = [];
      await pipeline(body, exactly(length), async (source: AsyncIterable<Buffer>) => {
        for await (const chunk of source) {
          chunks.push(chunk);
        }
      });
      const open = uploads.get(uploadId);
      if (!open) {
        throw new Error('NoSuchUpload');
      }
      open.parts.set(partNumber, Buffer.concat(chunks));
    },
    parts(_key, uploadId) {
      const open = uploads.get(uploadId);
      const held = open && [...open.parts].sort(([a], [b]) => a - b);
      return Promise.resolve(
        held?.map(([partNumber, bytes]) => ({ partNumber, byteSize: bytes.length, etag: '"e"' })),
      );
    },
  };
}

type Ending = 'complete' | 'abort' | 'sizeOf' | 'openUploads';

function ending(uploads: Uploads, objects: Objects): Pick<MultipartStore, Ending> {
  return {
    complete(key, uploadId, parts) {
      const open = uploads.get(uploadId);
      if (!open) {
        return Promise.resolve(false);
      }
      const bytes = Buffer.concat(parts.map((part) => open.parts.get(part.partNumber) as Buffer));
      objects.set(key, { bytes, contentType: 'application/octet-stream' });
      uploads.delete(uploadId);
      return Promise.resolve(true);
    },
    abort(_key, uploadId) {
      uploads.delete(uploadId);
      return Promise.resolve();
    },
    sizeOf: (key) => Promise.resolve(objects.get(key)?.bytes.length),
    openUploads: (prefix) =>
      Promise.resolve(
        [...uploads]
          .filter(([, open]) => open.key.startsWith(prefix))
          .map(([uploadId, { key, startedAt }]) => ({ key, uploadId, startedAt })),
      ),
  };
}

export function memoryMediaStore(): MemoryMediaStore {
  const store = memoryStore();
  const objects = store.objects as Objects;
  const uploads: Uploads = new Map();
  return {
    ...store,
    ...receiving(uploads),
    ...ending(uploads, objects),
    uploads,
    keys: () => [...objects.keys()],
  };
}
