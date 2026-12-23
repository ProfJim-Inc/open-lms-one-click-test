import { pipeline, type Readable } from 'node:stream';
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { s3Endpoint } from '../config.js';
import { exactly } from './counted.js';
import {
  type ByteRange,
  type ObjectStore,
  type PutOptions,
  servableRange,
  type StoredObject,
} from './object-store.js';
import { notStored } from './storage-errors.js';

type Env = Readonly<Record<string, string | undefined>>;

export interface S3Settings {
  endpoint: string;
  bucket: string;
  region: string;
  /** Requests go unsigned: a development SeaweedFS with no identities set up. */
  anonymous: boolean;
  /** S3_ACCESS_KEY_ID and its secret. Without them the AWS credential chain is asked. */
  keys?: { accessKeyId: string; secretAccessKey: string };
}

function keysOf(env: Env): Pick<S3Settings, 'keys'> {
  const { S3_ACCESS_KEY_ID: accessKeyId, S3_SECRET_ACCESS_KEY: secretAccessKey } = env;
  return accessKeyId && secretAccessKey ? { keys: { accessKeyId, secretAccessKey } } : {};
}

/** The store's settings, or undefined when no storage is set up. */
export function s3Settings(env: Env): S3Settings | undefined {
  const endpoint = s3Endpoint(env);
  if (!endpoint || !env.S3_BUCKET) {
    return undefined;
  }
  return {
    endpoint,
    bucket: env.S3_BUCKET,
    region: env.AWS_REGION ?? env.AWS_DEFAULT_REGION ?? 'us-east-1',
    anonymous: env.S3_ANONYMOUS === 'true',
    ...keysOf(env),
  };
}

function clientConfig(settings: S3Settings): S3ClientConfig {
  return {
    endpoint: settings.endpoint,
    region: settings.region,
    // SeaweedFS and most on-prem stores address buckets by path, not by host name.
    forcePathStyle: true,
    // Checksums only where S3 demands them: streamed uploads with checksum trailers
    // (aws-chunked) are refused by several S3-compatible stores.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    // A store that stops answering fails the request instead of holding it open for ever. Every
    // learner loading a file holds a socket, so the default of 50 would stall everything else.
    requestHandler: {
      httpAgent: { maxSockets: 500 },
      httpsAgent: { maxSockets: 500 },
      connectionTimeout: 5_000,
      socketTimeout: 120_000,
    },
    // Signed with the AWS credential chain unless the store is open.
    ...(settings.keys && { credentials: settings.keys }),
    ...(settings.anonymous && {
      credentials: { accessKeyId: '', secretAccessKey: '' },
      signer: { sign: (request) => Promise.resolve(request) },
    }),
  };
}

export const s3Client = (settings: S3Settings): S3Client => new S3Client(clientConfig(settings));

const isMissing = (err: unknown): boolean =>
  err instanceof S3ServiceException && (err.name === 'NoSuchKey' || err.name === 'NotFound');
const isBadRange = (err: unknown): boolean =>
  err instanceof S3ServiceException && err.$metadata.httpStatusCode === 416;

// "bytes 0-9/100" gives 100; without a range the length is the whole object.
function totalOf(contentRange: string | undefined, length: number): number {
  const total = contentRange ? Number(contentRange.split('/')[1]) : length;
  return Number.isFinite(total) ? total : length;
}

interface Target {
  client: S3Client;
  Bucket: string;
}

async function fetchObject(
  { client, Bucket }: Target,
  key: string,
  range?: ByteRange,
): Promise<StoredObject> {
  const Range = range ? `bytes=${range.start}-${range.end}` : undefined;
  const answer = await client.send(new GetObjectCommand({ Bucket, Key: key, Range }));
  const length = answer.ContentLength ?? 0;
  const totalLength = totalOf(answer.ContentRange, length);
  const served = range && answer.ContentRange ? servableRange(range, totalLength) : undefined;
  return {
    body: answer.Body as Readable,
    length,
    totalLength,
    contentType: answer.ContentType ?? 'application/octet-stream',
    ...(served && { range: served }),
  };
}

async function getObject(target: Target, key: string, range?: ByteRange) {
  try {
    return await fetchObject(target, key, range);
  } catch (err) {
    if (isMissing(err)) {
      return undefined;
    }
    if (range && isBadRange(err)) {
      return fetchObject(target, key);
    }
    throw err;
  }
}

async function putObject(
  { client, Bucket }: Target,
  key: string,
  body: Readable,
  options: PutOptions,
): Promise<void> {
  const checked = exactly(options.length);
  // Kept here as well: the client listens only while it reads, and may stop early.
  let fault: Error | undefined;
  const abort = new AbortController();
  checked.on('error', (err: Error) => {
    fault = err;
    abort.abort(err);
  });
  const checkedToTheEnd = new Promise<void>((resolve, reject) => {
    pipeline(body, checked, (err) => (err ? reject(err) : resolve()));
  });
  // A failure is thrown below. This only marks it as seen when the request fails first.
  checkedToTheEnd.catch(() => undefined);
  const { length: ContentLength, contentType: ContentType } = options;
  const command = new PutObjectCommand({
    Bucket,
    Key: key,
    Body: checked,
    ContentLength,
    ContentType,
  });
  try {
    await client.send(command, { abortSignal: abort.signal });
  } catch (err) {
    checked.destroy();
    throw fault ?? notStored(err);
  }
  // An empty object is stored before its body was read, so that may still turn out not empty.
  await checkedToTheEnd;
}

async function deleteBatch({ client, Bucket }: Target, keys: string[]): Promise<void> {
  const Objects = keys.map((Key) => ({ Key }));
  const answer = await client.send(
    new DeleteObjectsCommand({ Bucket, Delete: { Objects, Quiet: true } }),
  );
  if ((answer.Errors ?? []).length > 0) {
    throw new Error(`storage kept ${answer.Errors?.length} objects it was asked to remove`);
  }
}

// Lists from the start each round: a continuation would be taken against keys just removed.
async function deletePrefix(target: Target, prefix: string): Promise<void> {
  let last: string | undefined;
  for (;;) {
    const page = await target.client.send(
      new ListObjectsV2Command({ Bucket: target.Bucket, Prefix: prefix }),
    );
    const keys = (page.Contents ?? []).flatMap((item) => (item.Key ? [item.Key] : []));
    if (keys.length === 0) {
      return;
    }
    if (keys[0] === last) {
      throw new Error('storage lists an object it was asked to remove');
    }
    last = keys[0];
    await deleteBatch(target, keys);
  }
}

export function s3Store(settings: S3Settings): ObjectStore {
  const target = { client: s3Client(settings), Bucket: settings.bucket };
  return {
    put: (key, body, options) => putObject(target, key, body, options),
    get: (key, range) => getObject(target, key, range),
    deletePrefix: (prefix) => deletePrefix(target, prefix),
  };
}
