import { type ZodType } from 'zod';
import { ApiError } from './errors.js';

/** Where the next page starts, as text the caller hands back unread. */
export function encodeCursor(key: object | null): string | null {
  return key === null ? null : Buffer.from(JSON.stringify(key)).toString('base64url');
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** A cursor says only where a page starts: whose rows are listed never comes from it. */
export function decodeCursor<Key>(
  shape: ZodType<Key>,
  cursor: string | undefined,
): Key | undefined {
  if (cursor === undefined) {
    return undefined;
  }
  const key = shape.safeParse(parseJson(Buffer.from(cursor, 'base64url').toString('utf8')));
  if (!key.success) {
    throw new ApiError('validation_failed', 'Some of the input is not valid', [
      { path: 'query.cursor', message: 'This is not a cursor for this list' },
    ]);
  }
  return key.data;
}
