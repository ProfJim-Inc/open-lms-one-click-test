import { MAX_PACKAGE_BYTES, type PackageKind } from '../../../../_api/package-kind';
import { zipNames } from './zip-names';

export type PackageProblem =
  'empty' | 'too_big' | 'unreadable' | 'not_zip' | 'folder' | 'not_package';
export type Look = { ok: true; kind: PackageKind } | { ok: false; problem: PackageProblem };

const SCORM = 'imsmanifest.xml';
const CMI5 = 'cmi5.xml';
const IN_A_FOLDER = /^[^/]+\/(?:imsmanifest|cmi5)\.xml$/;

const no = (problem: PackageProblem): Look => ({ ok: false, problem });

function kindOf(names: readonly string[]): Look {
  if (names.includes(SCORM)) {
    return { ok: true, kind: 'scorm' };
  }
  if (names.includes(CMI5)) {
    return { ok: true, kind: 'cmi5' };
  }
  return no(names.some((name) => IN_A_FOLDER.test(name)) ? 'folder' : 'not_package');
}

/**
 * What kind of package a file is, or why it would be refused, before any of it is sent. The API
 * has an address for each kind and does not tell them apart itself.
 */
export async function lookAt(file: File): Promise<Look> {
  if (file.size === 0) {
    return no('empty');
  }
  if (file.size > MAX_PACKAGE_BYTES) {
    return no('too_big');
  }
  try {
    const names = await zipNames(file);
    return names === null ? no('not_zip') : kindOf(names);
  } catch {
    return no('unreadable');
  }
}
