import { type Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { memoryStore } from '../../../storage/memory-store.js';
import { type ObjectStore } from '../../../storage/object-store.js';
import { COURSE, imported, ORG, PACKAGE, PREFIX } from './importing.js';
import { refusalOf, validEntries, zipOnDisk } from './packages.js';
import { importPackage, packagePrefix } from '../import.js';
import { SCORM_MANIFEST } from '../manifest.js';

describe('importing a SCORM package', () => {
  it('stores every file under the package prefix, with its type, and reads the SCO', async () => {
    const store = memoryStore();
    const result = await imported(validEntries(), store);
    expect([...store.objects.keys()].sort()).toEqual([
      `${PREFIX}imsmanifest.xml`,
      `${PREFIX}index.html`,
      `${PREFIX}js/app.js`,
    ]);
    expect(store.objects.get(`${PREFIX}index.html`)?.contentType).toBe('text/html');
    expect(store.objects.get(`${PREFIX}js/app.js`)?.bytes.toString()).toBe(
      'window.started = true;',
    );
    expect(result.launch).toMatchObject({
      title: 'Fire safety basics',
      itemIdentifier: 'item1',
      launchFile: 'index.html',
      settings: { scormVersion: '1.2', masteryScore: 80 },
    });
    expect(result.files).toHaveLength(3);
    const held = [...store.objects.values()].reduce((sum, item) => sum + item.bytes.length, 0);
    expect(result.totalBytes).toBe(held);
  });

  it('builds the prefix from ids only', () => {
    expect(() => packagePrefix('scorm', ORG, '../other', PACKAGE)).toThrow();
    expect(PREFIX).toBe(`scorm/${ORG}/${COURSE}/${PACKAGE}/`);
  });

  it('stores nothing when a file unpacks to more than it declares', async () => {
    const store = memoryStore();
    const lying = { name: 'lie.txt', data: 'x'.repeat(5000), declaredSize: 10 };
    expect(await refusalOf(imported([...validEntries(), lying], store))).toBe('zip_bomb');
    expect(store.objects.size).toBe(0);
  });

  it('stores empty files, packed or not', async () => {
    const store = memoryStore();
    const empty = [0, 8].map((method) => ({ name: `empty${method}.txt`, data: '', method }));
    await imported([...validEntries(), ...empty], store);
    expect(store.objects.get(`${PREFIX}empty0.txt`)?.bytes).toHaveLength(0);
    expect(store.objects.get(`${PREFIX}empty8.txt`)?.bytes).toHaveLength(0);
  });

  it('gives the first failure, and reports a clean-up that fails too', async () => {
    const store = memoryStore();
    const leftovers: unknown[] = [];
    const lying = { name: 'lie.txt', data: 'x'.repeat(5000), declaredSize: 10 };
    const work = importPackage({
      zipPath: await zipOnDisk([...validEntries(), lying]),
      manifest: SCORM_MANIFEST,
      store: { ...store, deletePrefix: () => Promise.reject(new Error('cannot remove')) },
      prefix: PREFIX,
      onLeftover: (err) => leftovers.push(err),
    });
    expect(await refusalOf(work)).toBe('zip_bomb');
    expect(leftovers).toEqual([new Error('cannot remove')]);
  });

  it('removes what was stored when storage fails part way', async () => {
    const store = memoryStore();
    let puts = 0;
    const failing: ObjectStore = {
      ...store,
      put: async (key: string, body: Readable, options) => {
        puts += 1;
        if (puts === 2) {
          body.destroy();
          throw new Error('storage is down');
        }
        await store.put(key, body, options);
      },
    };
    await expect(imported(validEntries(), failing)).rejects.toThrow('storing failed');
    expect(store.objects.size).toBe(0);
  });
});
