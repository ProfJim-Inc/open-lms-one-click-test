import { z } from 'zod';
import { isCursorTime } from '@open-lms/contracts';
import { type AuditPosition } from '@open-lms/db';
import { ApiError } from '../errors.js';

const Position = z.tuple([z.string().refine(isCursorTime), z.guid()]);

// Not signed on purpose: a made-up one only starts the page elsewhere in the caller's own log.
export function encodeCursor(position: AuditPosition): string {
  return Buffer.from(JSON.stringify([position.at, position.id])).toString('base64url');
}

function parse(cursor: string): unknown {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
}

/** Checked in full here, so no value from a cursor reaches the database unless it can hold it. */
export function decodeCursor(cursor: string): AuditPosition {
  const position = Position.safeParse(parse(cursor));
  if (!position.success) {
    throw new ApiError('validation_failed', 'Some of the input is not valid', [
      { path: 'query.cursor', message: 'Not a cursor this list handed out' },
    ]);
  }
  const [at, id] = position.data;
  return { at, id: id.toLowerCase() };
}
