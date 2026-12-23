import { type FileHandle, open } from 'node:fs/promises';
import { type Readable } from 'node:stream';
import { type Entry } from 'yauzl';
import {
  checkedEntryName,
  collisionKey,
  decodedName,
  foldersOf,
  isArchiverLitter,
} from './entry-name.js';
import { type PackageLimits } from './limits.js';
import { refuseOverlaps } from './overlap.js';
import { PackageRefused, refuse } from './problems.js';
import { unpacked } from './unpack.js';
import { checkEntryKind, checkEntrySize, isDeflated } from './zip-entry.js';
import { dataStartOf, openDirectory } from './zip-file.js';

/**
 * One file of a package, as checked. Only these few values are kept of an entry: the archive
 * can hang 64 KiB of extra fields on each one, which would add up in memory.
 */
export interface PackageFile {
  name: string;
  /** Bytes it unpacks to; reading enforces it. */
  size: number;
  packedSize: number;
  deflated: boolean;
  crc32: number;
  headerOffset: number;
  dataStart: number;
}

export interface ZipListing {
  files: PackageFile[];
  /** The file's bytes, checked against the archive's own size and checksum as they are read. */
  open(file: PackageFile): Readable;
}

class Tally {
  readonly files: PackageFile[] = [];
  private readonly fileKeys = new Set<string>();
  private readonly folderKeys = new Set<string>();
  private unpackedBytes = 0;

  constructor(private readonly limits: PackageLimits) {}

  add(entry: Entry): void {
    const raw = decodedName(entry);
    const isFolder = raw.endsWith('/');
    checkEntryKind(entry, raw, isFolder);
    const name = checkedEntryName(isFolder ? raw.slice(0, -1) : raw, this.limits);
    if (isFolder) {
      this.addFolder(name);
      return;
    }
    checkEntrySize(entry, name, this.limits);
    this.unpackedBytes += entry.uncompressedSize;
    if (this.unpackedBytes > this.limits.maxUnpackedBytes) {
      refuse('too_large_unpacked', 'The package unpacks to more than allowed');
    }
    this.addFile(name);
    this.files.push({
      name,
      size: entry.uncompressedSize,
      packedSize: entry.compressedSize,
      deflated: isDeflated(entry),
      crc32: entry.crc32,
      headerOffset: entry.relativeOffsetOfLocalHeader,
      dataStart: 0,
    });
  }

  // Once stored, `a` and `a/b` cannot both exist: a name is either a file or a folder.
  private addFolder(name: string): void {
    const key = collisionKey(name);
    if (this.fileKeys.has(key)) {
      refuse('duplicate_path', 'A name in the package is both a file and a folder', name);
    }
    this.folderKeys.add(key);
    // Folders come from file names too: thirty deep, few files would name very many of them.
    if (this.folderKeys.size > this.limits.maxFiles) {
      refuse('too_many_files', 'The package holds more folders than allowed');
    }
  }

  private addFile(name: string): void {
    const key = collisionKey(name);
    if (this.fileKeys.has(key) || this.folderKeys.has(key)) {
      refuse('duplicate_path', 'Two files in the package have the same name', name);
    }
    for (const folder of foldersOf(name)) {
      this.addFolder(folder);
    }
    this.fileKeys.add(key);
  }
}

async function readFiles(handle: FileHandle, limits: PackageLimits): Promise<PackageFile[]> {
  const directory = await openDirectory(handle);
  if (directory.entryCount > limits.maxFiles) {
    refuse('too_many_files', 'The package holds more files than allowed');
  }
  const tally = new Tally(limits);
  for await (const entry of directory.eachEntry()) {
    tally.add(entry);
  }
  for (const file of tally.files) {
    const { headerOffset, packedSize } = file;
    file.dataStart = await dataStartOf(handle, directory.fileSize, headerOffset, packedSize);
  }
  refuseOverlaps(tally.files);
  return tally.files;
}

/** Reads a zip's directory under the package rules. Nothing is unpacked yet. */
export async function listZip(archive: string, limits: PackageLimits): Promise<ZipListing> {
  const handle = await open(archive, 'r');
  try {
    const files = await readFiles(handle, limits);
    return {
      files: files.filter((file) => !isArchiverLitter(file.name)),
      open: (file) => unpacked(archive, file),
    };
  } catch (err) {
    if (err instanceof PackageRefused) {
      throw err;
    }
    throw new PackageRefused(
      { code: 'not_a_zip', message: 'The file is not a zip archive, or it is damaged' },
      err,
    );
  } finally {
    await handle.close();
  }
}
