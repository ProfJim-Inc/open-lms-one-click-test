import { createReadStream } from 'node:fs';
import { pipeline, Readable } from 'node:stream';
import { crc32, createInflateRaw } from 'node:zlib';
import { PackageRefused } from './problems.js';
import { type PackageFile } from './zip.js';

const damaged = (file: PackageFile, cause?: unknown): PackageRefused =>
  new PackageRefused(
    { code: 'not_a_zip', path: file.name, message: 'A file in the package is damaged' },
    cause,
  );

const largerThanDeclared = (file: PackageFile): PackageRefused =>
  new PackageRefused({
    code: 'zip_bomb',
    path: file.name,
    message: 'A file in the package unpacks to more than it declares',
  });

const isInflateError = (err: unknown): boolean =>
  err instanceof Error && String((err as NodeJS.ErrnoException).code).startsWith('Z_');

function packedBytes(archive: string, file: PackageFile): Readable {
  if (file.packedSize === 0) {
    return Readable.from([]);
  }
  // Its own descriptor: files are read a few at a time, and one that fails disturbs no other.
  const end = file.dataStart + file.packedSize - 1;
  return createReadStream(archive, { start: file.dataStart, end });
}

async function* checkedBytes(archive: string, file: PackageFile): AsyncGenerator<Buffer> {
  const packed = packedBytes(archive, file);
  // The callback only marks the errors as seen: they reach the loop below through the stream.
  const bytes = file.deflated ? pipeline(packed, createInflateRaw(), () => undefined) : packed;
  let size = 0;
  let checksum = 0;
  try {
    for await (const chunk of bytes as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > file.size) {
        throw largerThanDeclared(file);
      }
      checksum = crc32(chunk, checksum);
      yield chunk;
    }
  } catch (err) {
    throw isInflateError(err) ? damaged(file, err) : err;
  }
  if (size !== file.size || checksum !== file.crc32) {
    throw damaged(file);
  }
}

/**
 * One file's bytes. They are counted and checked against what the archive declares as they
 * pass, and the stream fails with a `PackageRefused` when they do not match.
 */
export const unpacked = (archive: string, file: PackageFile): Readable =>
  Readable.from(checkedBytes(archive, file), { objectMode: false });
