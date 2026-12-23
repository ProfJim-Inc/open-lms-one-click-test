import 'server-only';
import { OrgUnitMemberParams, type OrgUnit } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ApiFailure } from '../../../../_api/admin-call';
import { fetchUnit, placeMember, removeMember } from '../../../../_api/org-units';
import { ORGANISATION_PATH } from './rules';

export type MemberChange = 'add' | 'remove';

export type MemberResult =
  /** `unit` is the unit after the change, for its count; null when it could not be read. */
  | { kind: 'added'; unit: OrgUnit | null }
  /** `still`: what else keeps the person in the unit, which stays. */
  | { kind: 'removed'; still: string[]; unit: OrgUnit | null }
  /** The API would not place them: they are deactivated, or someone else is changing things. */
  | { kind: 'not_placed' }
  /** Only a sync placed them, so they are removed where the sync reads from. */
  | { kind: 'by_source' }
  /** Someone else is changing this unit or person right now. */
  | { kind: 'busy' }
  /** The unit or the person is gone, or the person is no longer in the unit. */
  | { kind: 'gone' }
  | { kind: 'refused' }
  /** No clear answer came, so the change may or may not have been made. */
  | { kind: 'unreachable' }
  | { kind: 'signed_out' }
  | { kind: 'failed'; requestId: string | null };

const FAILED = { kind: 'failed', requestId: null } as const;
const SIGNED_OUT = { kind: 'signed_out' } as const;
const Change = z.enum(['add', 'remove']);
/** The detail the API gives a 409 when only a sync holds the person in the unit. */
const BY_SOURCE = 'source';

const PLAIN: Partial<Record<ApiFailure['kind'], MemberResult>> = {
  not_found: { kind: 'gone' },
  forbidden: { kind: 'refused' },
  signed_out: SIGNED_OUT,
  account: SIGNED_OUT,
  // A yes in a shape this build cannot read: the change may have been made.
  unreadable: { kind: 'unreachable' },
};

function conflictOf(change: MemberChange, paths: readonly string[]): MemberResult {
  if (change === 'add') {
    return { kind: 'not_placed' };
  }
  return { kind: paths.includes(BY_SOURCE) ? 'by_source' : 'busy' };
}

function failureOf(change: MemberChange, failure: ApiFailure): MemberResult {
  if (failure.kind === 'conflict') {
    return conflictOf(change, failure.paths ?? []);
  }
  if (failure.kind === 'unavailable') {
    // The API turns a caller away before doing anything when it cannot check who they are.
    return failure.reason === 'auth' ? FAILED : { kind: 'unreachable' };
  }
  if (failure.kind === 'error') {
    return { kind: 'failed', requestId: failure.requestId };
  }
  return PLAIN[failure.kind] ?? FAILED;
}

/** The unit as it is after a change, for the counts the tree and the card show. */
async function unitNow(id: string): Promise<OrgUnit | null> {
  const read = await fetchUnit(id);
  return read.ok ? read.data : null;
}

async function send(change: MemberChange, unitId: string, userId: string): Promise<MemberResult> {
  if (change === 'add') {
    const answer = await placeMember(unitId, userId);
    return answer.ok ? { kind: 'added', unit: await unitNow(unitId) } : failureOf(change, answer);
  }
  const answer = await removeMember(unitId, userId);
  return answer.ok
    ? { kind: 'removed', still: answer.data.remainingSources, unit: await unitNow(unitId) }
    : failureOf(change, answer);
}

const LOGGED: Partial<Record<MemberResult['kind'], string>> = {
  added: 'person placed',
  removed: 'person removed',
};
const KEEPS_PAGES: ReadonlySet<MemberResult['kind']> = new Set(['unreachable', 'failed']);

/**
 * Places a person in a unit or removes them. Every argument is read again as untrusted input,
 * and the server's log names a change by the ids alone.
 */
export async function changeMember(
  unitId: unknown,
  userId: unknown,
  change: unknown,
): Promise<MemberResult> {
  const ids = OrgUnitMemberParams.safeParse({ id: unitId, userId });
  const asked = Change.safeParse(change);
  if (!ids.success || !asked.success) {
    return FAILED;
  }
  const result = await send(asked.data, ids.data.id, ids.data.userId);
  if (!KEEPS_PAGES.has(result.kind)) {
    // The browser keeps pages it has shown; this makes it ask again for the unit.
    revalidatePath(ORGANISATION_PATH, 'layout');
  }
  const event = LOGGED[result.kind];
  if (event !== undefined) {
    console.info(`Teams: ${event} (unit ${ids.data.id}, person ${ids.data.userId}).`);
  }
  return result;
}
