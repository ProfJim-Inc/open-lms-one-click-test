import { resendInviteAction } from '../_actions/invite-actions';
import type { ResendResult } from '../_actions/invites';
import * as C from '../_copy/invites';
import { clockTime } from './invited-when';

/** How a resend ended, as the screen shows it. */
export type Resent =
  | { kind: 'sent' }
  /** No mail went out: the new link is passed on by hand. */
  | { kind: 'link'; link: string; because: 'not_configured' | 'failed' }
  /** Nothing new to show but a sentence. `reload`: the sign-in changed, so the page is read again. */
  | { kind: 'said'; text: string; reload: boolean };

const said = (text: string, reload = false): Resent => ({ kind: 'said', text, reload });

export function resentOf(result: ResendResult | { kind: 'not_sent' }): Resent {
  switch (result.kind) {
    case 'not_sent':
      return said(C.NOT_SENT);
    case 'wait':
      return said(C.waitCopy(result.until === null ? null : clockTime(result.until)));
    case 'refused':
      return said(
        C.withReference(C.INVITE_REFUSED[result.reason], result.requestId),
        result.reason === 'signed_out',
      );
    default:
      break;
  }
  if (result.mail === 'sent') {
    return { kind: 'sent' };
  }
  return result.link === null
    ? said(C.LINK_BECAUSE[result.mail])
    : { kind: 'link', link: result.link, because: result.mail };
}

/** Asks for a new invite for one person. A request that never left is an answer too. */
export async function askResend(personId: string): Promise<Resent> {
  try {
    return resentOf(await resendInviteAction(personId));
  } catch {
    return resentOf({ kind: 'not_sent' });
  }
}
