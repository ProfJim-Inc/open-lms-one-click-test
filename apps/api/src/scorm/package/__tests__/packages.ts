import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach } from 'vitest';
import { DEFAULT_LIMITS, type PackageLimits } from '../limits.js';
import { type PackageProblemCode, PackageRefused } from '../problems.js';
import { buildZip, type ZipEntrySpec } from './zip-builder.js';

export function manifest12(href = 'index.html', extra = ''): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="m1" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
  <organizations default="org1">
    <organization identifier="org1"><title>Fire safety</title>
      <item identifier="item1" identifierref="res1"><title>Fire safety basics</title>
        <adlcp:masteryscore>80</adlcp:masteryscore>
      </item>
      ${extra}
    </organization>
  </organizations>
  <resources>
    <resource identifier="res1" type="webcontent" adlcp:scormtype="sco" href="${href}">
      <file href="${href}"/>
    </resource>
    <resource identifier="res2" type="webcontent" adlcp:scormtype="sco" href="two.html"/>
  </resources>
</manifest>`;
}

export function manifest2004(version = '2004 4th Edition'): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="m2"
  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3">
  <metadata><schema>ADL SCORM</schema><schemaversion>${version}</schemaversion></metadata>
  <organizations default="org1"><organization identifier="org1"><title>Safety</title>
    <item identifier="item1" identifierref="res1"><title>Ladders</title>
      <adlcp:dataFromLMS>theme=light</adlcp:dataFromLMS>
      <adlcp:completionThreshold completedByMeasure="true" minProgressMeasure="0.9"/>
    </item>
  </organization></organizations>
  <resources>
    <resource identifier="res1" type="webcontent" adlcp:scormType="sco" href="index.html">
      <file href="index.html"/>
    </resource>
  </resources>
</manifest>`;
}

export const SECOND_SCO = '<item identifier="item2" identifierref="res2"><title>Two</title></item>';

export const validEntries = (): ZipEntrySpec[] => [
  { name: 'imsmanifest.xml', data: manifest12() },
  { name: 'index.html', data: '<html><body>Lesson</body></html>' },
  { name: 'js/app.js', data: 'window.started = true;' },
];

export const limits = (changes: Partial<PackageLimits> = {}): PackageLimits => ({
  ...DEFAULT_LIMITS,
  ...changes,
});

const folders: string[] = [];
afterEach(async () => {
  await Promise.all(folders.splice(0).map((f) => rm(f, { recursive: true, force: true })));
});

/** Writes bytes to a file of their own, removed after the test. */
export async function onDisk(bytes: Buffer): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'lms-zip-test-'));
  folders.push(folder);
  const path = join(folder, 'upload.zip');
  await writeFile(path, bytes);
  return path;
}

export const zipOnDisk = (entries: readonly ZipEntrySpec[]): Promise<string> =>
  onDisk(buildZip(entries));

/** The code a promise is refused with, or a failure when it is not refused as a package. */
export async function refusalOf(work: Promise<unknown>): Promise<PackageProblemCode> {
  try {
    await work;
  } catch (err) {
    if (err instanceof PackageRefused) {
      return err.code;
    }
    throw err;
  }
  throw new Error('expected the package to be refused');
}
