import { setTimeout as sleep } from 'node:timers/promises';
import { CreateBucketCommand, HeadBucketCommand, S3ServiceException } from '@aws-sdk/client-s3';
import { reasonOf } from '../errors.js';
import { type Log } from '../http/request-context.js';
import { s3Client, type S3Settings } from './s3-store.js';

const statusOf = (err: unknown) =>
  err instanceof S3ServiceException ? err.$metadata.httpStatusCode : undefined;

/** Makes the bucket when it is missing, as on a new Compose install. An existing one is kept. */
export async function ensureBucket(settings: S3Settings): Promise<void> {
  const client = s3Client(settings);
  const Bucket = settings.bucket;
  try {
    await client.send(new HeadBucketCommand({ Bucket }));
  } catch (err) {
    if (statusOf(err) !== 404) {
      throw err;
    }
    await client.send(new CreateBucketCommand({ Bucket })).catch((failed: unknown) => {
      // Another API instance made it first.
      if (statusOf(failed) !== 409) {
        throw failed;
      }
    });
  } finally {
    client.destroy();
  }
}

/** Keeps trying for ten minutes, because the file store may start after the API. */
export async function prepareBucket(
  ensure: () => Promise<void>,
  log: Log,
  { tries = 60, everyMs = 10_000 } = {},
): Promise<void> {
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      await ensure();
      return;
    } catch (err) {
      if (attempt === 1 || attempt === tries) {
        log({ level: 'warn', msg: 'the storage bucket is not ready', error: reasonOf(err) });
      }
    }
    await sleep(attempt < tries ? everyMs : 0);
  }
}
