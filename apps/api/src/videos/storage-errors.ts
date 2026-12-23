import { ApiError } from '../errors.js';
import { Refused } from './probe/index.js';

const MESSAGE = 'File storage is not available right now. Try again in a moment.';

export const storageUnavailable = (cause?: unknown): ApiError =>
  new ApiError('storage_unavailable', MESSAGE, undefined, cause === undefined ? {} : { cause });

/**
 * Runs a storage call. A failure of storage is told apart from one of ours, so callers retry.
 * `told` says it in other words than the usual ones.
 */
export async function fromStorage<T>(
  call: () => Promise<T>,
  told: (err: unknown) => ApiError = storageUnavailable,
): Promise<T> {
  try {
    return await call();
  } catch (err) {
    throw err instanceof ApiError || err instanceof Refused ? err : told(err);
  }
}
