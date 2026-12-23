import { randomBytes } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { memoryStore } from '../../../storage/memory-store.js';
import { imported } from './importing.js';
import { refusalOf, validEntries } from './packages.js';
import { type ZipEntrySpec } from './zip-builder.js';

describe('importing a damaged package', () => {
  // Big enough that several files are being read when the bad one is found.
  const bigFiles = (count: number): ZipEntrySpec[] =>
    Array.from({ length: count }, (_, n) => ({
      name: `media/${n}.bin`,
      data: randomBytes(2 * 1024 * 1024),
      method: 0,
    }));

  it('stops cleanly when one of several large files lies about its size', async () => {
    const store = memoryStore();
    const lying = { name: 'lie.bin', data: randomBytes(500_000), declaredSize: 100_000 };
    const entries = [...validEntries(), ...bigFiles(2), lying, ...bigFiles(4).slice(2)];
    expect(await refusalOf(imported(entries, store))).toBe('zip_bomb');
    expect(store.objects.size).toBe(0);
  });

  const bytes = randomBytes(200_000);
  const packed = deflateRawSync(bytes);
  const flipped = Buffer.from(packed);
  flipped[100_000] ^= 0xff;
  it.each<[string, Partial<ZipEntrySpec>]>([
    ['is not deflate data', { packed: Buffer.alloc(300, 0xff) }],
    ['stops half way', { packed: packed.subarray(0, 100_000) }],
    ['has one byte changed', { packed: flipped }],
    ['holds less than it declares', { data: 'short', declaredSize: 50 }],
    ['holds nothing where bytes are declared', { packed: Buffer.alloc(0) }],
  ])('refuses a package with a file that %s, and stores nothing', async (_what, damage) => {
    const store = memoryStore();
    const entry = { name: 'bad.bin', data: bytes, ...damage };
    expect(await refusalOf(imported([...validEntries(), entry], store))).toBe('not_a_zip');
    expect(store.objects.size).toBe(0);
  });

  it('refuses a package whose manifest is damaged', async () => {
    const [manifest, ...rest] = validEntries();
    const damaged = { ...manifest, packed: Buffer.alloc(300, 0xff) };
    expect(await refusalOf(imported([damaged, ...rest]))).toBe('not_a_zip');
  });
});
