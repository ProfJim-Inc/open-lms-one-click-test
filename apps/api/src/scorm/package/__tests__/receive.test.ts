import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { type RawBody } from '../../../http/raw-body.js';
import { refusalOf } from './packages.js';
import { receiveUpload } from '../receive.js';

const chunks = (count: number, size: number) =>
  Readable.from(Array.from({ length: count }, () => Buffer.alloc(size, 1)));

const bodyOf = (from: Readable, length?: number): RawBody => ({
  length,
  open: (via) => (via ? from.pipe(via) : from),
});

describe('receiving an upload', () => {
  it('writes the body to a file of its own and removes it on discard', async () => {
    const upload = await receiveUpload(bodyOf(Readable.from([Buffer.from('zip bytes')])), 100);
    expect(upload.bytes).toBe(9);
    expect((await readFile(upload.path)).toString()).toBe('zip bytes');
    await upload.discard();
    await expect(stat(upload.path)).rejects.toThrow();
  });

  it('refuses an upload that says it is too large, before reading it', async () => {
    const body = chunks(1, 10);
    expect(await refusalOf(receiveUpload(bodyOf(body, 101), 100))).toBe('too_large');
    expect(body.readableEnded).toBe(false);
  });

  it('stops an upload as soon as it passes the limit, whatever it declared', async () => {
    let given = 0;
    const endless = Readable.from(
      (function* () {
        for (;;) {
          given += 1000;
          yield Buffer.alloc(1000);
        }
      })(),
    );
    expect(await refusalOf(receiveUpload(bodyOf(endless, 5), 10_000))).toBe('too_large');
    expect(given).toBeLessThan(200_000);
  });

  it('says that there may be no room when the disk is full', async () => {
    const full = Object.assign(new Error('write'), { code: 'ENOSPC' });
    const open = () => new Readable({ read: (): void => undefined }).destroy(full);
    await expect(receiveUpload({ length: 5, open }, 10)).rejects.toMatchObject({
      code: 'storage_unavailable',
    });
  });

  it('leaves no file behind when an upload is refused part way', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'lms-receive-test-'));
    vi.stubEnv('TMPDIR', folder).stubEnv('TEMP', folder).stubEnv('TMP', folder);
    try {
      const kept = await receiveUpload(bodyOf(chunks(1, 10)), 100);
      expect(await readdir(folder)).toHaveLength(1);
      await kept.discard();
      expect(await refusalOf(receiveUpload(bodyOf(chunks(50, 1000)), 10_000))).toBe('too_large');
      expect(await readdir(folder)).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
      await rm(folder, { recursive: true, force: true });
    }
  });
});
