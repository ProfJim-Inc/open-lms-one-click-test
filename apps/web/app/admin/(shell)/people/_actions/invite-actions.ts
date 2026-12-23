'use server';

import {
  cancelInvite,
  invitePeople,
  resendInvite,
  type CancelResult,
  type ResendResult,
  type SendResult,
} from './invites';

// Server actions, so Next.js checks that a call comes from this site before it runs. Each
// argument is read again as untrusted input by the function it is handed to.
export async function invitePeopleAction(input: unknown): Promise<SendResult> {
  return invitePeople(input);
}

export async function resendInviteAction(id: unknown): Promise<ResendResult> {
  return resendInvite(id);
}

export async function cancelInviteAction(id: unknown): Promise<CancelResult> {
  return cancelInvite(id);
}
