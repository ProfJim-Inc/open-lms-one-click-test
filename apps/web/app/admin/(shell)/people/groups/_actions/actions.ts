'use server';

import { changeGroup, makeGroup, removeGroup } from './change';
import type { CreateResult, DeleteResult, EditResult } from './change';
import { addMembers, removeMembers } from './members';
import type { AddResult, RemoveResult } from './members';

// Server actions, so Next.js checks that a call comes from this site before it runs. The
// arguments are typed for the screens only: each is read again as untrusted input.
export async function makeGroupAction(input: unknown): Promise<CreateResult> {
  return makeGroup(input);
}

export async function changeGroupAction(id: string, changes: unknown): Promise<EditResult> {
  return changeGroup(id, changes);
}

export async function deleteGroupAction(id: string): Promise<DeleteResult> {
  return removeGroup(id);
}

export async function addMembersAction(id: string, personIds: string[]): Promise<AddResult> {
  return addMembers(id, personIds);
}

export async function removeMembersAction(id: string, personIds: string[]): Promise<RemoveResult> {
  return removeMembers(id, personIds);
}
