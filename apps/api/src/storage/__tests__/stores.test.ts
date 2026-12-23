import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fakeS3, type FakeS3 } from './fake-s3.js';
import { exactly } from '../counted.js';
import { memoryStore } from '../memory-store.js';
import { LengthMismatch, type ObjectStore } from '../object-store.js';
import { s3Settings, s3Store } from '../s3-store.js';

const BUCKET = 'lms';
let s3: FakeS3;
beforeAll(async () => {
  s3 = await fakeS3(BUCKET);
});
afterAll(() => s3.close());

async function text(store: ObjectStore, key: string, range?: { start: number; end: number }) {
  const found = await store.get(key, range);
  if (!found) {
    return undefined;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of found.body) {
    chunks.push(Buffer.from(chunk as Buffer));
  }
  return { ...found, body: Buffer.concat(chunks).toString() };
}

const body = (value: string) => Readable.from([Buffer.from(value)]);

/** All of its bytes, and only a while later its end, or a failure. */
async function* slowEnd(value: string, failure?: Error) {
  yield Buffer.from(value);
  await sleep(100);
  if (failure) {
    throw failure;
  }
}

const stores: [string, () => ObjectStore][] = [
  ['in memory', memoryStore],
  [
    'on S3',
    () => s3Store({ endpoint: s3.endpoint, bucket: BUCKET, region: 'us-east-1', anonymous: true }),
  ],
];

describe.each(stores)('an object store %s', (_name, make) => {
  it('gives back what was put, with its type', async () => {
    const store = make();
    await store.put('scorm/a/index.html', body('<p>hi</p>'), {
      length: 9,
      contentType: 'text/html',
    });
    expect(await text(store, 'scorm/a/index.html')).toMatchObject({
      body: '<p>hi</p>',
      length: 9,
      totalLength: 9,
      contentType: 'text/html',
    });
  });

  it('serves a byte range, and the whole object for a range past its end', async () => {
    const store = make();
    await store.put('r/clip.mp4', body('0123456789'), { length: 10, contentType: 'video/mp4' });
    expect(await text(store, 'r/clip.mp4', { start: 2, end: 4 })).toMatchObject({
      body: '234',
      length: 3,
      totalLength: 10,
      range: { start: 2, end: 4 },
    });
    expect(await text(store, 'r/clip.mp4', { start: 8, end: 99 })).toMatchObject({
      body: '89',
      range: { start: 8, end: 9 },
    });
    const past = await text(store, 'r/clip.mp4', { start: 50, end: 60 });
    expect(past).toMatchObject({ body: '0123456789', totalLength: 10 });
    expect(past?.range).toBeUndefined();
  });

  it('answers nothing for a missing object', async () => {
    expect(await make().get('nothing/here')).toBeUndefined();
  });

  it('removes a prefix, over several pages, and leaves other prefixes', async () => {
    const store = make();
    for (const key of ['p/1', 'p/2', 'p/3', 'p/4', 'p/5', 'q/1']) {
      await store.put(key, body('x'), { length: 1, contentType: 'text/plain' });
    }
    await store.deletePrefix('p/');
    expect(await store.get('p/3')).toBeUndefined();
    expect(await text(store, 'q/1')).toMatchObject({ body: 'x' });
  });

  it('refuses a body longer or shorter than its declared length', async () => {
    const store = make();
    await expect(store.put('l/a', body('abc'), { length: 2, contentType: 'x' })).rejects.toThrow();
    const late = Readable.from([Buffer.from('ab'), Buffer.from('c')]);
    await expect(store.put('l/c', late, { length: 2, contentType: 'x' })).rejects.toThrow();
    await expect(store.put('l/b', body('abc'), { length: 4, contentType: 'x' })).rejects.toThrow();
    await expect(store.put('l/d', body('a'), { length: 0, contentType: 'x' })).rejects.toThrow();
    for (const key of ['l/a', 'l/b', 'l/c']) {
      expect(await store.get(key)).toBeUndefined();
    }
  });

  it('takes an empty body', async () => {
    const store = make();
    await store.put('e/empty', Readable.from([]), { length: 0, contentType: 'x' });
    expect(await text(store, 'e/empty')).toMatchObject({ body: '', totalLength: 0 });
  });

  it('keeps nothing of a body that fails after its last byte', async () => {
    const store = make();
    const failing = Readable.from(slowEnd('0123456789', new Error('bad checksum')));
    const put = store.put('f/bad', failing, { length: 10, contentType: 'x' });
    await expect(put).rejects.toThrow('bad checksum');
    expect(await store.get('f/bad')).toBeUndefined();
  });
});

describe('the S3 store', () => {
  it('sends unsigned requests to an open store', async () => {
    s3.signed.length = 0;
    const store = s3Store({ endpoint: s3.endpoint, bucket: BUCKET, region: 'x', anonymous: true });
    await store.get('a');
    expect(s3.signed).toEqual([false]);
  });

  it('finishes when the store ends the connection before a body has ended', async () => {
    const store = s3Store({ endpoint: s3.endpoint, bucket: BUCKET, region: 'x', anonymous: true });
    s3.hangsUp = true;
    try {
      const late = Readable.from(slowEnd('0123456789'));
      await store.put('h/late', late, { length: 10, contentType: 'x' });
    } finally {
      s3.hangsUp = false;
    }
    expect(await text(store, 'h/late')).toMatchObject({ body: '0123456789' });
  });

  it.each([
    [500, /may be full: ask an admin/],
    [507, /may be full: ask an admin/],
    [403, /not available right now/],
  ])('says so when the store answers a new object with %i', async (status, message) => {
    const store = s3Store({ endpoint: s3.endpoint, bucket: BUCKET, region: 'x', anonymous: true });
    s3.refuses = status;
    try {
      const put = store.put('n/1', body('x'), { length: 1, contentType: 'text/plain' });
      await expect(put).rejects.toMatchObject({
        code: 'storage_unavailable',
        message: expect.stringMatching(message) as string,
      });
    } finally {
      s3.refuses = undefined;
    }
  });

  it('fails when the store keeps an object it was asked to remove', async () => {
    const store = s3Store({ endpoint: s3.endpoint, bucket: BUCKET, region: 'x', anonymous: true });
    await store.put('stuck/1', body('x'), { length: 1, contentType: 'text/plain' });
    s3.stuck.add('stuck/1');
    await expect(store.deletePrefix('stuck/')).rejects.toThrow('storage kept 1 objects');
  });

  it('gives up when a removed object is still listed', async () => {
    const store = s3Store({ endpoint: s3.endpoint, bucket: BUCKET, region: 'x', anonymous: true });
    await store.put('ghost/1', body('x'), { length: 1, contentType: 'text/plain' });
    s3.ghosts.add('ghost/1');
    await expect(store.deletePrefix('ghost/')).rejects.toThrow('asked to remove');
  });

  it('is set up from the environment only when there is an address and a bucket', () => {
    expect(s3Settings({ S3_ENDPOINT: 'http://storage:8333' })).toBeUndefined();
    expect(s3Settings({ S3_HOST: 'files', S3_BUCKET: 'lms', S3_ANONYMOUS: 'true' })).toEqual({
      endpoint: 'http://files:8333',
      bucket: 'lms',
      region: 'us-east-1',
      anonymous: true,
    });
    expect(
      s3Settings({ S3_ENDPOINT: 'http://s', S3_BUCKET: 'b', AWS_REGION: 'eu-west-1' }),
    ).toEqual({ endpoint: 'http://s', bucket: 'b', region: 'eu-west-1', anonymous: false });
  });
});

describe('a counted body', () => {
  it('fails at the first byte too many, without waiting for the end', async () => {
    const counted = exactly(2);
    const failure = new Promise<Error>((resolve) => counted.once('error', resolve));
    counted.write(Buffer.from('abc'));
    expect(await failure).toEqual(new LengthMismatch(2, 3));
    expect(counted.read()).toBeNull();
  });
});
