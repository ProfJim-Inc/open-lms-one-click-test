import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transform, type TransformCallback } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { type RawBody } from '../../http/raw-body.js';
import { isDiskFull, notStored } from '../../storage/storage-errors.js';
import { PackageRefused } from './problems.js';

export interface ReceivedUpload {
  path: string;
  bytes: number;
  /** Removes the file and its folder. Safe to call more than once. */
  discard(): Promise<void>;
}

const tooLarge = (): PackageRefused =>
  new PackageRefused({ code: 'too_large', message: 'The upload is larger than allowed' });

function capped(maxBytes: number, counted: { bytes: number }): Transform {
  return new Transform({
    transform(chunk: Buffer, _encoding, done: TransformCallback) {
      counted.bytes += chunk.length;
      done(counted.bytes > maxBytes ? tooLarge() : null, chunk);
    },
  });
}

/**
 * Writes an upload to a file of its own, stopping as soon as it passes `maxBytes`. The declared
 * length is checked first, so an upload that says it is too large is refused before any byte.
 */
export async function receiveUpload(body: RawBody, maxBytes: number): Promise<ReceivedUpload> {
  if (body.length !== undefined && body.length > maxBytes) {
    throw tooLarge();
  }
  const folder = await mkdtemp(join(tmpdir(), 'lms-upload-'));
  const discard = () => rm(folder, { recursive: true, force: true });
  const path = join(folder, 'package.zip');
  const counted = { bytes: 0 };
  try {
    await pipeline(body.open(capped(maxBytes, counted)), createWriteStream(path, { flags: 'wx' }));
  } catch (err) {
    await discard();
    throw isDiskFull(err) ? notStored(err) : err;
  }
  return { path, bytes: counted.bytes, discard };
}
