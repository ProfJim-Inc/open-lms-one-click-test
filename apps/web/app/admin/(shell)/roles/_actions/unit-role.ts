import 'server-only';
import { OrgUnitMemberParams } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ApiFailure } from '../../../../_api/admin-call';
import { loadMe } from '../../../../_api/me';
import { fetchPerson } from '../../../../_api/people';
import { giveUnitRole, removeUnitRole } from '../../../../_api/unit-roles';
import { abilitiesFor } from '../../people/_person/rules';
import { ROLES_PATH } from '../_state/address';

export type UnitRoleChange = 'give' | 'remove';

export type UnitRoleResult =
  | { kind: 'given' }
  /** `still`: what else gives the person the role there, which stays. */
  | { kind: 'removed'; still: string[] }
  /** The person is deactivated: a role over a unit is not given to them. */
  | { kind: 'deactivated' }
  /** Only a sync or a sign-in group gave it, so it is removed where it was given. */
  | { kind: 'by_source' }
  /** The unit, the person or the role there is gone. */
  | { kind: 'gone' }
  | { kind: 'refused' }
  /** The person may do more than the viewer, so the viewer changes none of their roles. */
  | { kind: 'above_you' }
  | { kind: 'unreachable' }
  | { kind: 'signed_out' }
  | { kind: 'failed'; requestId: string | null };

const MANAGER = 'manager';
const FAILED = { kind: 'failed', requestId: null } as const;
const Change = z.enum(['give', 'remove']);

const SIGNED_OUT = { kind: 'signed_out' } as const;
const PLAIN: Partial<Record<ApiFailure['kind'], UnitRoleResult>> = {
  not_found: { kind: 'gone' },
  forbidden: { kind: 'refused' },
  signed_out: SIGNED_OUT,
  account: SIGNED_OUT,
  // A yes in a shape this build cannot read: the change may have been made.
  unreadable: { kind: 'unreachable' },
};

function failureOf(change: UnitRoleChange, failure: ApiFailure): UnitRoleResult {
  if (failure.kind === 'conflict') {
    return change === 'give' ? { kind: 'deactivated' } : { kind: 'by_source' };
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

async function send(change: UnitRoleChange, unitId: string, userId: string) {
  if (change === 'give') {
    const answer = await giveUnitRole(unitId, MANAGER, userId);
    return answer.ok ? ({ kind: 'given' } as const) : failureOf(change, answer);
  }
  const answer = await removeUnitRole(unitId, MANAGER, userId);
  return answer.ok
    ? ({ kind: 'removed', still: answer.data.remainingSources } as const)
    : failureOf(change, answer);
}

/**
 * The API answers every "you may not" with one code. Whether it was about the person is worked
 * out from a fresh read of both; when nothing explains it, the answer stays the plain refusal.
 */
async function whyRefused(result: UnitRoleResult, userId: string): Promise<UnitRoleResult> {
  if (result.kind !== 'refused') {
    return result;
  }
  const [me, person] = await Promise.all([loadMe(), fetchPerson(userId)]);
  const above = me.kind === 'ok' && person.ok && abilitiesFor(me.me, person.data).locked;
  return above ? { kind: 'above_you' } : result;
}

/** Gives or removes manager over one unit. Every argument is read again as untrusted input. */
export async function changeUnitRole(
  unitId: unknown,
  userId: unknown,
  change: unknown,
): Promise<UnitRoleResult> {
  const ids = OrgUnitMemberParams.safeParse({ id: unitId, userId });
  const asked = Change.safeParse(change);
  if (!ids.success || !asked.success) {
    return FAILED;
  }
  const sent = await send(asked.data, ids.data.id, ids.data.userId);
  const result = await whyRefused(sent, ids.data.userId);
  if (result.kind !== 'unreachable' && result.kind !== 'failed') {
    revalidatePath(ROLES_PATH);
  }
  return result;
}
