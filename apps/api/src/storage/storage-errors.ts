import { S3ServiceException } from '@aws-sdk/client-s3';
import { ApiError } from '../errors.js';

const NOT_NOW = 'File storage is not available right now. Try again in a moment.';
const MAYBE_FULL =
  'File storage did not take the file. It may be full: ask an admin to make room, then try again.';

// SeaweedFS answers a plain 500 when it has no room, so the answer cannot say for certain.
const FULL_STATUS = new Set([500, 507]);

export const isDiskFull = (err: unknown): boolean =>
  err instanceof Error && 'code' in err && err.code === 'ENOSPC';

function mayBeFull(err: unknown): boolean {
  if (err instanceof S3ServiceException) {
    return FULL_STATUS.has(err.$metadata.httpStatusCode ?? 0);
  }
  return isDiskFull(err);
}

/** A file that could not be stored, for the person who sent it and, as its cause, for the log. */
export function notStored(err: unknown): ApiError {
  const full = mayBeFull(err);
  const reason = `a file was not stored${full ? ', check the free disk space' : ''}`;
  const cause = new Error(reason, { cause: err });
  return new ApiError('storage_unavailable', full ? MAYBE_FULL : NOT_NOW, undefined, { cause });
}
