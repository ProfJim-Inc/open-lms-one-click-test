import yauzl, { type Entry } from 'yauzl';
import { type PackageLimits } from './limits.js';
import { refuse } from './problems.js';

// C0 and C1 controls, DEL, what Windows refuses in a name (the colon covers `C:/`), and three
// characters an XML listing of the storage cannot carry, so such a file could not be removed.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARACTER = /[\u0000-\u001f\u007f-\u009f\\:*?"<>|\ufffd-\uffff]/u;
const UTF8_FLAG = 0x800;
const UNICODE_PATH_FIELD = 0x7075;
const strictUtf8 = new TextDecoder('utf-8', { fatal: true });

/**
 * An entry's name as text: from its Unicode Path field when it has one. Many archivers write
 * UTF-8 without the flag that says so, so valid UTF-8 is read as UTF-8, and only other bytes
 * as the old CP437.
 */
export function decodedName(entry: Entry): string {
  const saysHow =
    (entry.generalPurposeBitFlag & UTF8_FLAG) !== 0 ||
    entry.extraFields.some((field) => field.id === UNICODE_PATH_FIELD);
  if (!saysHow) {
    try {
      return strictUtf8.decode(entry.fileNameRaw);
    } catch {
      // Not UTF-8: the zip format's own default applies.
    }
  }
  const { generalPurposeBitFlag, fileNameRaw, extraFields } = entry;
  return yauzl.getFileNameLowLevel(generalPurposeBitFlag, fileNameRaw, extraFields, true);
}

/** Files an archiver adds that are never part of the content. */
export function isArchiverLitter(name: string): boolean {
  return name.startsWith('__MACOSX/') || name === '.DS_Store' || name.endsWith('/.DS_Store');
}

/**
 * The name a zip entry is stored and served under, or a refusal. The name must stay inside the
 * package however it is joined to a key or a path: no drive, no `.` or `..` part, no backslash,
 * no control character, and no empty part, which an absolute path starts with.
 */
export function checkedEntryName(given: string, limits: PackageLimits): string {
  // First, because it can make a name three times as long.
  const name = given.normalize('NFC');
  const segments = name.split('/');
  const unsafe =
    UNSAFE_CHARACTER.test(name) ||
    segments.some((part) => part === '' || part === '.' || part === '..');
  if (unsafe) {
    refuse('unsafe_path', 'A file name in the package points outside it or cannot be stored', name);
  }
  if (Buffer.byteLength(name) > limits.maxNameBytes || segments.length > limits.maxNameSegments) {
    refuse('unsafe_path', 'A file name in the package is too long or too deep', name);
  }
  return name;
}

/** Two checked names with one key would be one file on a case-insensitive disk. */
export const collisionKey = (name: string): string => name.toLowerCase();

/** Every folder a file sits in: `a/b/c.js` is in `a` and `a/b`. */
export function foldersOf(name: string): string[] {
  const parts = name.split('/').slice(0, -1);
  return parts.map((_, index) => parts.slice(0, index + 1).join('/'));
}
