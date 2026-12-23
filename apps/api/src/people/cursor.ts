import { z } from 'zod';
import { PEOPLE_LIMITS } from '@open-lms/contracts';
import { type PagePosition } from '@open-lms/db';
import { ApiError } from '../errors.js';

// Lower-casing can lengthen a few letters, so twice the longest name or email.
const SORT_NAME_MAX = Math.max(PEOPLE_LIMITS.displayName, PEOPLE_LIMITS.email) * 2;
const Position = z.tuple([
  z
    .string()
    .max(SORT_NAME_MAX)
    .regex(/^[^\p{Cc}]*$/u),
  z.guid(),
]);

// Not signed on purpose: a made-up one only starts the page elsewhere in the caller's own list.
export function encodeCursor(position: PagePosition): string {
  return Buffer.from(JSON.stringify([position.sortName, position.id])).toString('base64url');
}

function parse(cursor: string): unknown {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
}

export function decodeCursor(cursor: string): PagePosition {
  const position = Position.safeParse(parse(cursor));
  if (!position.success) {
    throw new ApiError('validation_failed', 'Some of the input is not valid', [
      { path: 'query.cursor', message: 'Not a cursor this list handed out' },
    ]);
  }
  const [sortName, id] = position.data;
  return { sortName, id };
}
