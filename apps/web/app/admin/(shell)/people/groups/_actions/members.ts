import 'server-only';
import {
  GroupMemberIdsBody,
  GroupParams,
  type GroupMembersAdded,
  type GroupMembersRemoved,
} from '@open-lms/contracts';
import type { ApiResult } from '../../../../../_api/admin-call';
import { addGroupMembers, removeGroupMembers } from '../../../../../_api/groups';
import { FAILED, forgetShownGroups, reasonOf, type Refused } from './outcome';

export type AddResult = { kind: 'added'; outcome: GroupMembersAdded } | Refused;
export type RemoveResult = { kind: 'removed'; outcome: GroupMembersRemoved } | Refused;

function read(id: unknown, personIds: unknown): { id: string; personIds: string[] } | null {
  const params = GroupParams.safeParse({ id });
  const body = GroupMemberIdsBody.safeParse({ personIds });
  return params.success && body.success
    ? { id: params.data.id, personIds: body.data.personIds }
    : null;
}

// A change, a group that went away or a lost permission changes what the screens show.
function forgetAfter(answer: ApiResult<unknown>): void {
  if (answer.ok || answer.kind === 'not_found' || answer.kind === 'forbidden') {
    forgetShownGroups();
  }
}

/** Adds people by hand. Safe to send twice: the answer says what became of each one. */
export async function addMembers(id: unknown, personIds: unknown): Promise<AddResult> {
  const given = read(id, personIds);
  if (given === null) {
    return FAILED;
  }
  const answer = await addGroupMembers(given.id, given.personIds);
  forgetAfter(answer);
  return answer.ok ? { kind: 'added', outcome: answer.data } : reasonOf(answer, 'failed');
}

/** Ends what was added by hand. A sync's hold stays, and the answer says so. */
export async function removeMembers(id: unknown, personIds: unknown): Promise<RemoveResult> {
  const given = read(id, personIds);
  if (given === null) {
    return FAILED;
  }
  const answer = await removeGroupMembers(given.id, given.personIds);
  forgetAfter(answer);
  return answer.ok ? { kind: 'removed', outcome: answer.data } : reasonOf(answer, 'failed');
}
