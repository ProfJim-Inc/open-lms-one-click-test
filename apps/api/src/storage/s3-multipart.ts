import { pipeline } from 'node:stream/promises';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  ListMultipartUploadsCommand,
  paginateListParts,
  S3ServiceException,
  UploadPartCommand,
  type ListMultipartUploadsCommandOutput,
  type S3Client,
} from '@aws-sdk/client-s3';
import { exactly } from './counted.js';
import {
  type MultipartStore,
  type OpenUpload,
  type PartBody,
  type StoredPart,
} from './multipart-store.js';

interface Target {
  client: S3Client;
  Bucket: string;
}

const isGone = (err: unknown): boolean =>
  err instanceof S3ServiceException && err.$metadata.httpStatusCode === 404;

/** What `ask` answers, or `gone` when storage says there is no such thing. */
async function unlessGone<T, G>(ask: () => Promise<T>, gone: G): Promise<T | G> {
  try {
    return await ask();
  } catch (err) {
    if (isGone(err)) {
      return gone;
    }
    throw err;
  }
}

async function putPart(
  { client, Bucket }: Target,
  target: { Key: string; UploadId: string; PartNumber: number },
  { body, length }: PartBody,
): Promise<void> {
  const checked = exactly(length);
  // Storage may fail after the last byte went in, when nothing listens to this stream any more.
  checked.on('error', () => undefined);
  const abort = new AbortController();
  // Ends the request to storage as soon as the sender goes away or sends the wrong amount.
  const flowing = pipeline(body, checked).catch((err: unknown) => {
    abort.abort(err);
    throw err;
  });
  const input = { Bucket, ...target, Body: checked, ContentLength: length };
  const storing = client.send(new UploadPartCommand(input), { abortSignal: abort.signal });
  storing.catch((err: Error) => checked.destroy(err));
  const [flowed, stored] = await Promise.allSettled([flowing, storing]);
  if (stored.status === 'rejected' && !abort.signal.aborted) {
    throw stored.reason;
  }
  if (flowed.status === 'rejected') {
    throw flowed.reason;
  }
}

async function listParts(target: Target, Key: string, UploadId: string): Promise<StoredPart[]> {
  const { client, Bucket } = target;
  const found: StoredPart[] = [];
  for await (const page of paginateListParts({ client }, { Bucket, Key, UploadId })) {
    for (const { PartNumber = 0, Size = 0, ETag = '' } of page.Parts ?? []) {
      found.push({ partNumber: PartNumber, byteSize: Size, etag: ETag });
    }
  }
  return found;
}

async function listUploads({ client, Bucket }: Target, Prefix: string): Promise<OpenUpload[]> {
  const found: OpenUpload[] = [];
  let after: { KeyMarker?: string; UploadIdMarker?: string } | undefined = {};
  while (after) {
    const page: ListMultipartUploadsCommandOutput = await client.send(
      new ListMultipartUploadsCommand({ Bucket, Prefix, ...after }),
    );
    for (const { Key, UploadId, Initiated } of page.Uploads ?? []) {
      if (Key && UploadId && Initiated) {
        found.push({ key: Key, uploadId: UploadId, startedAt: Initiated });
      }
    }
    const more = page.IsTruncated === true && page.NextKeyMarker !== undefined;
    after = more
      ? { KeyMarker: page.NextKeyMarker, UploadIdMarker: page.NextUploadIdMarker }
      : undefined;
  }
  return found;
}

const joined = (parts: readonly StoredPart[]) => ({
  Parts: parts.map(({ partNumber, etag }) => ({ PartNumber: partNumber, ETag: etag })),
});

export function s3Multipart(client: S3Client, Bucket: string): MultipartStore {
  const target = { client, Bucket };
  return {
    async start(Key) {
      const { UploadId } = await client.send(new CreateMultipartUploadCommand({ Bucket, Key }));
      if (!UploadId) {
        throw new Error('storage started an upload without giving its id');
      }
      return UploadId;
    },
    putPart: (Key, UploadId, PartNumber, part) =>
      putPart(target, { Key, UploadId, PartNumber }, part),
    parts: (key, uploadId) => unlessGone(() => listParts(target, key, uploadId), undefined),
    complete: (Key, UploadId, parts) =>
      unlessGone(async () => {
        const input = { Bucket, Key, UploadId, MultipartUpload: joined(parts) };
        await client.send(new CompleteMultipartUploadCommand(input));
        return true;
      }, false),
    async abort(Key, UploadId) {
      const command = new AbortMultipartUploadCommand({ Bucket, Key, UploadId });
      await unlessGone(() => client.send(command), undefined);
    },
    sizeOf: (Key) =>
      unlessGone(
        async () => (await client.send(new HeadObjectCommand({ Bucket, Key }))).ContentLength,
        undefined,
      ),
    openUploads: (prefix) => listUploads(target, prefix),
  };
}
