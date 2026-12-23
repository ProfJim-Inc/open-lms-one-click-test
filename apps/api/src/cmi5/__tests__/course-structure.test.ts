import { describe, expect, it } from 'vitest';
import { PREFIX } from '../../scorm/package/__tests__/importing.js';
import { onDisk, refusalOf } from '../../scorm/package/__tests__/packages.js';
import { buildZip } from '../../scorm/package/__tests__/zip-builder.js';
import { importPackage } from '../../scorm/package/import.js';
import { memoryStore } from '../../storage/memory-store.js';
import { cmi5Zip, courseXml } from './cmi5-world.js';
import { CMI5_MANIFEST } from '../course-structure.js';

const store = memoryStore();
const imported = async (zip: Buffer) =>
  importPackage({ zipPath: await onDisk(zip), manifest: CMI5_MANIFEST, store, prefix: PREFIX });

describe('importing a cmi5 package', () => {
  it('reads the title, the one AU and the file it starts from', async () => {
    const xml = courseXml({ url: 'start%20here/index.html?page=1' });
    const extra = [{ name: 'start here/index.html', data: 'x' }];
    const { launch, files } = await imported(cmi5Zip(xml, extra));
    expect(launch).toMatchObject({ title: 'Ladder safety', launchFile: 'start here/index.html' });
    expect(launch.course.aus).toHaveLength(1);
    expect(files).toHaveLength(3);
  });

  it('takes an AU on a web site of its own, and says so', async () => {
    const { launch } = await imported(cmi5Zip(courseXml({ url: 'https://au.example.org/start' })));
    expect(launch).toMatchObject({ launchFile: null, warnings: ['external-url'] });
  });

  it('tells the author when the course structure is too long', async () => {
    const zip = cmi5Zip(`${courseXml()}<!--${'x'.repeat(1_000_000)}-->`);
    await expect(imported(zip)).rejects.toMatchObject({
      code: 'manifest_too_large',
      message: expect.stringMatching(
        /^cmi5\.xml is longer than the 1,000,000 characters allowed\./,
      ),
    });
  });

  it.each([
    ['no course structure', 'no_manifest', buildZip([{ name: 'a/cmi5.xml', data: courseXml() }])],
    ['a course structure that is not one', 'manifest_invalid', cmi5Zip('<course/>')],
    [
      'an AU that is not in the package',
      'launch_file_missing',
      cmi5Zip(courseXml({ url: 'b.html' })),
    ],
    ['an address that leaves the package', 'manifest_invalid', cmi5Zip(courseXml({ url: '../b' }))],
    ['more than one AU', 'multi_au_unsupported', cmi5Zip(courseXml({}, {}))],
  ])('refuses %s', async (_what, code, zip) => {
    const before = store.objects.size;
    expect(await refusalOf(imported(zip))).toBe(code);
    expect(store.objects.size).toBe(before);
  });
});
