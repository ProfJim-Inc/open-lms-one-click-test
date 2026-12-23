import { type StoredDetails } from '../audit.js';
import { type AuditRow } from './query.js';

export interface PartyKey {
  type: string;
  id: string;
}

/** The kinds of thing a person was put in or taken out of, by the detail that holds the id. */
const WITHIN: readonly (readonly [detail: string, type: string])[] = [
  ['courseId', 'course'],
  ['groupId', 'group'],
];

/** Where a change to a person was made: the course they were enrolled in, or the group. */
export function withinOf(details: StoredDetails): PartyKey | undefined {
  for (const [detail, type] of WITHIN) {
    const id = details[detail];
    if (typeof id === 'string') {
      return { type, id };
    }
  }
  return undefined;
}

/** Everyone and everything one record names. */
export function partiesIn(row: AuditRow, within: PartyKey | undefined): PartyKey[] {
  const actor = row.actorId === null ? [] : [{ type: row.actorType, id: row.actorId }];
  return [...actor, { type: row.targetType, id: row.targetId }, ...(within ? [within] : [])];
}
