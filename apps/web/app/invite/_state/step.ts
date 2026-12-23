import type { OpenedInvite } from '../../_api/open-invite';

/** What the page shows: `continue` is the page as it was before accounts were made by an invite. */
export type InviteStep = 'continue' | 'password' | 'joined' | 'invalid' | 'unavailable';

/** A first password is asked for only when the account made with the invite still has none. */
export function stepOf(opened: OpenedInvite): InviteStep {
  if (opened.kind !== 'open') {
    return opened.kind;
  }
  return opened.invite.account === 'needs_password' ? 'password' : 'continue';
}
