import { type Entry } from 'yauzl';
import { type PackageLimits } from './limits.js';
import { refuse } from './problems.js';

const STORED = 0;
const DEFLATED = 8;
const MADE_ON_UNIX = 3;
const FILE_TYPE_MASK = 0o170000;
const REGULAR_FILE = 0o100000;
const DIRECTORY = 0o040000;

export const isDeflated = (entry: Entry): boolean => entry.compressionMethod === DEFLATED;

/** The Unix file type in the entry's attributes, or 0 when the archiver did not record one. */
function unixFileType(entry: Entry): number {
  if (entry.versionMadeBy >>> 8 !== MADE_ON_UNIX) {
    return 0;
  }
  return (entry.externalFileAttributes >>> 16) & FILE_TYPE_MASK;
}

/** Refuses an entry that is not a plain file or folder, or that this server cannot unpack. */
export function checkEntryKind(entry: Entry, name: string, isFolder: boolean): void {
  const type = unixFileType(entry);
  const expected = isFolder ? DIRECTORY : REGULAR_FILE;
  if (type !== 0 && type !== expected) {
    refuse('unsafe_file_type', 'The package holds a link or a special file', name);
  }
  if (entry.isEncrypted()) {
    refuse('unsupported_entry', 'The package holds an encrypted file', name);
  }
  if (entry.compressionMethod !== STORED && entry.compressionMethod !== DEFLATED) {
    refuse('unsupported_entry', 'The package uses a compression this server cannot unpack', name);
  }
  if (isFolder && entry.uncompressedSize > 0) {
    refuse('unsupported_entry', 'A folder entry in the package holds data', name);
  }
}

/** Refuses a file larger than allowed, or one that unpacks to far more than it takes. */
export function checkEntrySize(entry: Entry, name: string, limits: PackageLimits): void {
  if (entry.uncompressedSize > limits.maxFileBytes) {
    refuse('file_too_large', 'A file in the package is larger than allowed', name);
  }
  const ratio = entry.uncompressedSize / Math.max(entry.compressedSize, 1);
  if (entry.uncompressedSize > limits.ratioCheckFrom && ratio > limits.maxRatio) {
    refuse('zip_bomb', 'A file in the package unpacks to far more than its packed size', name);
  }
}
