import { z } from 'zod';
import { memberListPosition, type Database, type GroupListPosition } from '@open-lms/db';
import { ApiError } from '../errors.js';

// Longer than the sort key of any group name. A NUL is the one character Postgres refuses.
const SORT_NAME_MAX = 1024;
const Position = z.tuple([
  z
    .string()
    .max(SORT_NAME_MAX)
    .regex(/^[^\0]*$/),
  z.guid(),
]);

// Not signed on purpose: the organisation and the group always come from the request, so a
// made-up cursor only starts the page somewhere else in a list the caller may read anyway.
export function encodeCursor(position: GroupListPosition | null): string | null {
  if (!position) {
    return null;
  }
  return Buffer.from(JSON.stringify([position.sortName, position.id])).toString('base64url');
}

// A member list sorts by name or email. Its cursor holds only the id of the last person shown,
// so no name or email ends up in an address, and no name is too long for a cursor.
const MemberPosition = z.tuple([z.guid()]);

export function encodeMemberCursor(position: GroupListPosition | null): string | null {
  return position && Buffer.from(JSON.stringify([position.id])).toString('base64url');
}

function parse(cursor: string): unknown {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
}

const refused = (message: string): ApiError =>
  new ApiError('validation_failed', 'Some of the input is not valid', [
    { path: 'query.cursor', message },
  ]);
const NOT_HANDED_OUT = 'Not a cursor this list handed out';

export function decodeCursor(cursor: string | undefined): GroupListPosition | undefined {
  if (cursor === undefined) {
    return undefined;
  }
  const position = Position.safeParse(parse(cursor));
  if (!position.success) {
    throw refused(NOT_HANDED_OUT);
  }
  const [sortName, id] = position.data;
  return { sortName, id };
}

/** The id of the person a member list is continued after. */
export function decodeMemberCursor(cursor: string | undefined): string | undefined {
  if (cursor === undefined) {
    return undefined;
  }
  const position = MemberPosition.safeParse(parse(cursor));
  if (!position.success) {
    throw refused(NOT_HANDED_OUT);
  }
  return position.data[0];
}

/**
 * Where the list goes on: the place of the cursor's person in the caller's organisation. A person
 * who was deleted, or who is in another organisation, has no place, and the list starts again.
 */
export async function memberPositionOf(
  db: Database,
  organisationId: string,
  cursor: string | undefined,
): Promise<GroupListPosition | undefined> {
  const personId = decodeMemberCursor(cursor);
  if (personId === undefined) {
    return undefined;
  }
  const position = await memberListPosition(db, organisationId, personId);
  if (!position) {
    throw refused('This cursor no longer points into the list');
  }
  return position;
}
