import { createHash } from 'node:crypto';
import { type PersonPosition } from '@open-lms/db';
import { z, type ZodType } from 'zod';
import { ApiError } from '../errors.js';

// Postgres refuses a NUL in text, so a cursor that holds one is turned away here.
const text = (longest: number) =>
  z
    .string()
    .max(longest)
    .refine((value) => !value.includes('\u0000'));

/** Where a page of units ended. */
export const UnitCursor = z.strictObject({ name: text(1000), id: z.guid() });
// The most of a name a cursor holds, in bytes of JSON text. A cursor stays far below the 4096
// characters a query may give it however long the name, whatever JSON escapes and whatever script.
const NAME_IN_CURSOR = 1500;

/**
 * Where a page of people ended; a person may have no display name. A name too long for a cursor
 * is cut, and `whole` says which name it was the beginning of.
 */
export const PersonCursor = z.strictObject({
  name: text(NAME_IN_CURSOR).nullable(),
  id: z.guid(),
  whole: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});

/**
 * Where a page ended, as text the caller hands back for the next one. It holds only the sort
 * key: which organisation and which units are read is decided again on every request.
 */
export const encodeCursor = (position: object): string =>
  Buffer.from(JSON.stringify(position)).toString('base64url');

const jsonLength = (text: string): number => Buffer.byteLength(JSON.stringify(text));

// Cut by code point, so a cut never splits a character in two.
function beginning(name: string): string {
  let kept = '';
  for (const character of name) {
    if (jsonLength(kept + character) > NAME_IN_CURSOR) {
      break;
    }
    kept += character;
  }
  return kept;
}

/** The cursor of a list of people that ended at this person. */
export function personCursor({ name, id }: PersonPosition): string {
  if (name === null || jsonLength(name) <= NAME_IN_CURSOR) {
    return encodeCursor({ name, id });
  }
  const whole = createHash('sha256').update(name, 'utf8').digest('hex');
  return encodeCursor({ name: beginning(name), id, whole });
}

function read(text: string): unknown {
  try {
    return JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
}

export function decodeCursor<T>(shape: ZodType<T>, text: string | undefined): T | undefined {
  if (text === undefined) {
    return undefined;
  }
  const parsed = shape.safeParse(read(text));
  if (!parsed.success) {
    throw new ApiError('validation_failed', 'Some of the input is not valid', [
      { path: 'query.cursor', message: 'This is not a cursor this list gave out' },
    ]);
  }
  return parsed.data;
}
