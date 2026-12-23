import { cancelInviteAction } from '../_actions/invite-actions';
import * as C from '../_copy/invites';

/** How cancelling an invite ended. `reload`: the sign-in changed, so the page is read again. */
export type Cancelled = { kind: 'cancelled' } | { kind: 'said'; text: string; reload: boolean };

/** Asks to end one person's invite. A request that never left is an answer too. */
export async function askCancel(personId: string): Promise<Cancelled> {
  try {
    const result = await cancelInviteAction(personId);
    return result.kind === 'cancelled'
      ? result
      : {
          kind: 'said',
          text: C.withReference(C.INVITE_REFUSED[result.reason], result.requestId),
          reload: result.reason === 'signed_out',
        };
  } catch {
    return { kind: 'said', text: C.NOT_SENT, reload: false };
  }
}
