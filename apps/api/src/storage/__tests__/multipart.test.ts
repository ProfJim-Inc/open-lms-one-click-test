import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { type AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureBucket } from '../bucket.js';
import { s3MediaStore, type MediaStore } from '../media-store.js';
import { memoryMediaStore } from '../memory-multipart.js';
import { type S3Settings } from '../s3-store.js';

const MiB = 1024 * 1024;
const PART = 5 * MiB;

// CI runs the storage server every install runs and sets this; the rest uses memory.
const endpoint = process.env.TEST_S3_ENDPOINT;
const settings: S3Settings = {
  endpoint: endpoint ?? '',
  bucket: `test-${randomUUID()}`,
  region: 'us-east-1',
  anonymous: true,
};

const stores: [string, () => MediaStore, boolean][] = [
  ['in memory', memoryMediaStore, true],
  ['on SeaweedFS', () => s3MediaStore(settings), endpoint !== undefined],
];

const sending = (bytes: Buffer, length = bytes.length) => ({
  body: Readable.from([bytes]),
  length,
});

async function bytesOf(store: MediaStore, key: string, range?: { start: number; end: number }) {
  const found = await store.get(key, range);
  const chunks: Buffer[] = [];
  for await (const chunk of found?.body ?? []) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

describe.each(stores.filter(([, , here]) => here))('a large file %s', (name, make) => {
  let store: MediaStore;
  const newKey = () => `videos/org/${randomUUID()}`;

  beforeAll(async () => {
    store = make();
    if (name !== 'in memory') {
      await ensureBucket(settings);
      await ensureBucket(settings);
    }
  });

  it('is joined from parts sent out of order and sent again', async () => {
    const key = newKey();
    const upload = await store.start(key);
    await store.putPart(key, upload, 2, sending(Buffer.from('end')));
    await store.putPart(key, upload, 1, sending(Buffer.alloc(PART, 'x')));
    await store.putPart(key, upload, 1, sending(Buffer.alloc(PART, 'a')));
    const parts = await store.parts(key, upload);
    expect(parts?.map(({ partNumber, byteSize }) => [partNumber, byteSize])).toEqual([
      [1, PART],
      [2, 3],
    ]);
    expect(await store.complete(key, upload, parts ?? [])).toBe(true);
    expect(await store.sizeOf(key)).toBe(PART + 3);
    expect((await bytesOf(store, key, { start: PART - 2, end: PART + 2 })).toString()).toBe(
      'aaend',
    );
    expect(await store.parts(key, upload)).toBeUndefined();
  });

  it('keeps no part that is shorter or longer than announced', async () => {
    const key = newKey();
    const upload = await store.start(key);
    for (const wrong of [4, 6]) {
      await expect(
        store.putPart(key, upload, 1, sending(Buffer.from('12345'), wrong)),
      ).rejects.toThrow('expected');
    }
    expect(await store.parts(key, upload)).toEqual([]);
    await store.abort(key, upload);
  });

  it('keeps nothing of a part whose sender fails after its last byte', async () => {
    const key = newKey();
    const upload = await store.start(key);
    const failing = Readable.from(
      (async function* lateFailure() {
        yield Buffer.from('12345');
        await sleep(50);
        throw new Error('sender left');
      })(),
    );
    await expect(store.putPart(key, upload, 1, { body: failing, length: 5 })).rejects.toThrow(
      'sender left',
    );
    expect(await store.parts(key, upload)).toEqual([]);
    await store.abort(key, upload);
  });

  it('is listed while open, and gone once aborted, however often', async () => {
    const key = newKey();
    const upload = await store.start(key);
    const open = (await store.openUploads('videos/')).find((one) => one.uploadId === upload);
    expect(open?.key).toBe(key);
    expect(Math.abs(Date.now() - (open?.startedAt.getTime() ?? 0))).toBeLessThan(60_000);
    await store.abort(key, upload);
    await store.abort(key, upload);
    expect((await store.openUploads('videos/')).some((one) => one.uploadId === upload)).toBe(false);
    expect(await store.sizeOf(key)).toBeUndefined();
  });

  it('is removed by its key', async () => {
    const key = newKey();
    const upload = await store.start(key);
    await store.putPart(key, upload, 1, sending(Buffer.from('one')));
    await store.complete(key, upload, (await store.parts(key, upload)) ?? []);
    await store.deletePrefix(key);
    expect(await store.sizeOf(key)).toBeUndefined();
  });
});

describe('storage that hangs up on a part', () => {
  // A part that fits in the socket's buffers has been read to its end when the failure comes.
  it.each([1000, 100_000, 200_000, PART])('fails a part of %i bytes, and only it', async (size) => {
    const server = createServer((req) => {
      req.once('data', () => setTimeout(() => req.socket.destroy(), 20));
      req.on('error', () => undefined);
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    const store = s3MediaStore({ ...settings, endpoint: `http://127.0.0.1:${port}` });
    await expect(store.putPart('videos/x', 'up', 1, sending(Buffer.alloc(size)))).rejects.toThrow();
    server.close();
  });
});

describe.runIf(endpoint)('SeaweedFS', () => {
  it('lists more parts than fit on one page', async () => {
    const store = s3MediaStore(settings);
    const key = `videos/org/${randomUUID()}`;
    const upload = await store.start(key);
    for (let from = 1; from <= 1010; from += 20) {
      const numbers = Array.from({ length: Math.min(20, 1011 - from) }, (_, index) => from + index);
      await Promise.all(
        numbers.map((n) => store.putPart(key, upload, n, sending(Buffer.from('x')))),
      );
    }
    expect(await store.parts(key, upload)).toHaveLength(1010);
    await store.abort(key, upload);
  }, 120_000);
});
