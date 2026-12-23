import 'server-only';
import { GroupChangesBody, GroupParams, NewGroupBody, type Group } from '@open-lms/contracts';
import type { z } from 'zod';
import type { ApiFailure } from '../../../../../_api/admin-call';
import { createGroup, deleteGroup, fetchGroup, updateGroup } from '../../../../../_api/groups';
import {
  FAILED,
  forgetShownGroups,
  invalidOf,
  reasonOf,
  refused,
  SHOWS_FRESH,
  type Invalid,
  type Refused,
} from './outcome';

export type CreateResult = { kind: 'created'; id: string } | Invalid | Refused;
export type EditResult = { kind: 'saved'; group: Group } | Invalid | Refused;
export type DeleteResult = { kind: 'deleted' } | Refused;

const issueNames = (error: z.ZodError): string[] =>
  error.issues.map((issue) => issue.path.join('.'));

const whyNot = (failure: ApiFailure, conflict: Refused['reason']): Invalid | Refused =>
  failure.kind === 'invalid' ? invalidOf(failure.paths) : reasonOf(failure, conflict);

/** A refusal, after which the screens read the group again when it may have changed. */
function refusal(failure: ApiFailure, conflict: Refused['reason']): Invalid | Refused {
  const result = whyNot(failure, conflict);
  if (result.kind === 'refused' && SHOWS_FRESH.has(result.reason)) {
    forgetShownGroups();
  }
  return result;
}

/** Makes a group by hand. The browser then goes to it. */
export async function makeGroup(input: unknown): Promise<CreateResult> {
  const body = NewGroupBody.safeParse(input);
  if (!body.success) {
    return invalidOf(issueNames(body.error));
  }
  const answer = await createGroup(body.data);
  if (!answer.ok) {
    // Drawing the page again could take the form away, and the reason with it.
    return whyNot(answer, 'name_taken');
  }
  forgetShownGroups();
  return { kind: 'created', id: answer.data.id };
}

/** Renames a group made by hand, or changes its description; `''` clears the description. */
export async function changeGroup(id: unknown, changes: unknown): Promise<EditResult> {
  const params = GroupParams.safeParse({ id });
  if (!params.success) {
    return FAILED;
  }
  const body = GroupChangesBody.safeParse(changes);
  if (!body.success) {
    return invalidOf(issueNames(body.error));
  }
  const answer = await updateGroup(params.data.id, body.data);
  if (!answer.ok) {
    return refusal(answer, 'synced');
  }
  forgetShownGroups();
  return { kind: 'saved', group: answer.data };
}

// A 409 on delete is a sync's group or one still in use; only a fresh read tells them apart.
async function whyNotDeleted(id: string): Promise<Refused> {
  const fresh = await fetchGroup(id);
  if (!fresh.ok) {
    return fresh.kind === 'not_found' ? refused('gone') : FAILED;
  }
  return refused(fresh.data.source === 'manual' ? 'in_use' : 'synced');
}

/** Deletes a group made by hand and every membership in it. The people stay. */
export async function removeGroup(id: unknown): Promise<DeleteResult> {
  const params = GroupParams.safeParse({ id });
  if (!params.success) {
    return FAILED;
  }
  const answer = await deleteGroup(params.data.id);
  if (answer.ok) {
    forgetShownGroups();
    return { kind: 'deleted' };
  }
  if (answer.kind === 'conflict') {
    forgetShownGroups();
    return whyNotDeleted(params.data.id);
  }
  const result = refusal(answer, 'in_use');
  return result.kind === 'invalid' ? FAILED : result;
}
