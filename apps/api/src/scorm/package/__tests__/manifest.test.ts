import { describe, expect, it } from 'vitest';
import { imported, withManifest } from './importing.js';
import { manifest12, manifest2004, refusalOf, SECOND_SCO, validEntries } from './packages.js';

const TOO_LONG =
  'imsmanifest.xml is longer than the 1,000,000 characters allowed. Export the course again with fewer files, or split it into smaller courses.';

describe('the manifest of a package', () => {
  it('finds a launch file whose href is percent-encoded and has parameters', async () => {
    const result = await imported([
      { name: 'imsmanifest.xml', data: manifest12('my%20lesson/start.html?page=1') },
      { name: 'my lesson/start.html', data: 'x' },
    ]);
    expect(result.launch.launchFile).toBe('my lesson/start.html');
    expect(result.launch.launchHref).toBe('my%20lesson/start.html?page=1');
  });

  it('refuses a package without imsmanifest.xml at the top', async () => {
    const entries = validEntries().map((entry) =>
      entry.name === 'imsmanifest.xml' ? { ...entry, name: 'course/imsmanifest.xml' } : entry,
    );
    expect(await refusalOf(imported(entries))).toBe('no_manifest');
  });

  it('refuses a manifest the reader refuses', async () => {
    expect(await refusalOf(imported(withManifest('<manifest>')))).toBe('manifest_invalid');
  });

  it('refuses a manifest with more characters than allowed', async () => {
    const maxManifestLength = manifest12().length - 1;
    expect(await refusalOf(imported(validEntries(), undefined, { maxManifestLength }))).toBe(
      'manifest_too_large',
    );
  });

  it('takes a manifest of a million characters, and tells the author about one more', async () => {
    const ofLength = (length: number): string => {
      const without = manifest12('index.html', '<!---->').length;
      return manifest12('index.html', `<!--${'x'.repeat(length - without)}-->`);
    };
    const result = await imported(withManifest(ofLength(1_000_000)));
    expect(result.launch.launchFile).toBe('index.html');
    await expect(imported(withManifest(ofLength(1_000_001)))).rejects.toMatchObject({
      code: 'manifest_too_large',
      message: TOO_LONG,
    });
  });

  it('says the same about one it refuses by its size in bytes', async () => {
    const manifest = Buffer.alloc(4_000_001, 0xff);
    await expect(
      imported(withManifest(manifest), undefined, { maxRatio: 1e9 }),
    ).rejects.toMatchObject({
      code: 'manifest_too_large',
      message: TOO_LONG,
    });
  });

  it('refuses a manifest with too many bytes before it reads them', async () => {
    const notText = withManifest(Buffer.alloc(41, 0xff));
    expect(await refusalOf(imported(notText, undefined, { maxManifestLength: 10 }))).toBe(
      'manifest_too_large',
    );
  });

  it('refuses a manifest that is not UTF-8', async () => {
    const latin1 = Buffer.from(manifest12().replace('Fire safety', 'S\u00e9curit\u00e9'), 'latin1');
    expect(await refusalOf(imported(withManifest(latin1)))).toBe('manifest_invalid');
  });

  it('refuses a package with more than one SCO, and one with none', async () => {
    expect(await refusalOf(imported(withManifest(manifest12('index.html', SECOND_SCO))))).toBe(
      'multi_sco_unsupported',
    );
    const assetsOnly = manifest12().replaceAll('adlcp:scormtype="sco"', 'adlcp:scormtype="asset"');
    expect(await refusalOf(imported(withManifest(assetsOnly)))).toBe('no_sco');
  });

  it('reads a SCORM 2004 package, with the settings its item gives', async () => {
    const result = await imported(withManifest(manifest2004()));
    expect(result.launch).toEqual({
      title: 'Ladders',
      itemIdentifier: 'item1',
      launchFile: 'index.html',
      launchHref: 'index.html',
      settings: {
        scormVersion: '2004',
        completionThreshold: 0.9,
        scaledPassingScore: null,
        maxTimeAllowed: null,
        timeLimitAction: null,
        launchData: 'theme=light',
        objectiveIds: [],
      },
      warnings: [],
    });
  });

  it('refuses a SCORM version it does not know', async () => {
    const odd = withManifest(manifest2004('2010 1st Edition'));
    expect(await refusalOf(imported(odd))).toBe('scorm_version_unsupported');
  });

  it('refuses a damaged SCORM 2004 manifest', async () => {
    const noResources = manifest2004().replace(/<resources>.*<\/resources>/su, '');
    expect(await refusalOf(imported(withManifest(noResources)))).toBe('manifest_invalid');
  });

  it('refuses a package whose SCO file is not in it', async () => {
    expect(await refusalOf(imported(withManifest(manifest12('missing.html'))))).toBe(
      'launch_file_missing',
    );
  });
});
