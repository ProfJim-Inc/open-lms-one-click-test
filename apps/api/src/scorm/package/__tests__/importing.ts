import { memoryStore } from '../../../storage/memory-store.js';
import { type ObjectStore } from '../../../storage/object-store.js';
import { type ImportedPackage, importPackage, packagePrefix } from '../import.js';
import { type PackageLaunch, SCORM_MANIFEST } from '../manifest.js';
import { limits, validEntries, zipOnDisk } from './packages.js';
import { type ZipEntrySpec } from './zip-builder.js';

export const ORG = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
export const COURSE = '1c9f7b1f-7b66-4e1f-8e66-1e1f6f9f7b02';
export const PACKAGE = '2d0f8c2f-8c77-4f2f-9f77-2f2f7f0f8c03';
export const PREFIX = packagePrefix('scorm', ORG, COURSE, PACKAGE);

/** Imports a zip of these entries, as an upload would. */
export async function imported(
  entries: ZipEntrySpec[],
  store: ObjectStore = memoryStore(),
  changes = {},
): Promise<ImportedPackage<PackageLaunch>> {
  return importPackage({
    zipPath: await zipOnDisk(entries),
    manifest: SCORM_MANIFEST,
    store,
    prefix: PREFIX,
    limits: limits(changes),
  });
}

/** The valid package, with another manifest. */
export const withManifest = (manifest: string | Buffer): ZipEntrySpec[] => [
  { name: 'imsmanifest.xml', data: manifest },
  ...validEntries().slice(1),
];
