import 'server-only';
import { revalidatePath } from 'next/cache';
import type { ApiFailure } from '../../../../../_api/admin-call';
import type { GroupReason } from '../_copy/groups';

export type GroupField = 'name' | 'description';
export const GROUP_FIELDS: readonly GroupField[] = ['name', 'description'];

export interface Refused {
  kind: 'refused';
  reason: GroupReason;
  /** The API's reference for an error, for support. */
  requestId: string | null;
}
export interface Invalid {
  kind: 'invalid';
  fields: GroupField[];
}

export const refused = (reason: GroupReason, requestId: string | null = null): Refused => ({
  kind: 'refused',
  reason,
  requestId,
});
export const FAILED = refused('failed');

const NAME_PATH = 'body.name';
const BODY = 'body.';

/** The fields named, or a plain failure when any of it cannot be put on a field. */
export function invalidOf(names: readonly string[]): Invalid | Refused {
  const known = (name: string): name is GroupField =>
    (GROUP_FIELDS as readonly string[]).includes(name);
  const fields = names.map((name) => (name.startsWith(BODY) ? name.slice(BODY.length) : name));
  return fields.length > 0 && fields.every(known)
    ? { kind: 'invalid', fields: GROUP_FIELDS.filter((field) => fields.includes(field)) }
    : FAILED;
}

// Failures whose reason is the same whatever was asked.
const PLAIN: Readonly<Partial<Record<ApiFailure['kind'], GroupReason>>> = {
  forbidden: 'not_allowed',
  not_found: 'gone',
  unreadable: 'unreachable',
  signed_out: 'signed_out',
  account: 'signed_out',
};

/**
 * Why the API said no, as a plain reason. `conflict` is the reason for a 409 that names no
 * field; one that names the name is always a name clash.
 */
export function reasonOf(failure: ApiFailure, conflict: GroupReason): Refused {
  const plain = PLAIN[failure.kind];
  if (plain !== undefined) {
    return refused(plain);
  }
  switch (failure.kind) {
    case 'conflict':
      return refused(failure.paths?.includes(NAME_PATH) ? 'name_taken' : conflict);
    case 'unavailable':
      // The API turns a caller away before doing anything when it cannot check who they are.
      return refused(failure.reason === 'auth' ? 'failed' : 'unreachable');
    case 'error':
      return refused('failed', failure.requestId);
    default:
      return FAILED;
  }
}

// The browser keeps pages it has shown; this makes it ask again for people and groups.
export const forgetShownGroups = (): void => revalidatePath('/admin/people', 'layout');

/** Changes that may have changed what the screens show, so they are read again. */
export const SHOWS_FRESH: ReadonlySet<GroupReason> = new Set([
  'gone',
  'synced',
  'name_taken',
  'not_allowed',
]);
