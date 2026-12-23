import { INVITE_LIMITS } from '@open-lms/contracts';
import type { InviteReason } from '../_actions/invite-outcome';
import type { InviteField } from '../_actions/invite-fields';
import type { RowStatus, WayBack } from '../_invite/result-rows';

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

export const INVITE_PEOPLE = 'Invite people';
export const INVITE_ABOUT = 'Each person gets an email with a link to join.';
/** The invite gives a person their place; it does not make the account they sign in with. */
export const NEEDS_ACCOUNT =
  "New people also need a sign-in account, unless your organisation's own sign-in already knows them.";
/** The one phrase for an install whose outgoing email was never configured. */
export const MAIL_NOT_SET_UP = 'Email configuration is not set up';
export const NO_MAIL = `${MAIL_NOT_SET_UP}. You'll get a link to copy for each person.`;
export const EMAILS_LABEL = 'Emails';
export const EMAILS_HINT = `One per line, or separated by commas. Up to ${INVITE_LIMITS.emails}.`;
export const ROLE_LABEL = 'Role';
export const ONLY_LEARNERS = 'People you invite join as learners.';
export const TEAM_LABEL = 'Team (optional)';
export const TEAM_SEARCH = 'Search teams';
export const TEAM_NONE = 'No team';
export const TEAM_FAILED = 'The teams could not be loaded. Try again.';
export const NO_TEAMS = 'You can add teams later in Teams.';
export const SEND = 'Send invites';
export const SENDING = 'Sending';
export const CANCEL = 'Cancel';
export const DONE = 'Done';
export const RESULTS_TITLE = 'Invite results';
export const RESULTS_LIST = 'Result for each address';
export const NO_EMAIL_SENT = 'No email was sent.';
export const KEEP_LINKS =
  'Copy each link and pass it on yourself. The links are not shown again after you close this.';
export const LINKS_NO_MAIL = `${MAIL_NOT_SET_UP}. ${KEEP_LINKS}`;

export const NO_EMAILS = 'Add at least one email address.';
export const NONE_VALID = 'None of these is a valid email address.';
export const tooManyCopy = (over: number): string =>
  `You can invite up to ${INVITE_LIMITS.emails} people at a time. Remove ${over}.`;

export const FIELD_COPY: Readonly<Record<InviteField, string>> = {
  emails: 'Check the addresses and try again. One of them is too long.',
  role: 'Pick a role from the list.',
  unitId: 'Pick a team from the list.',
};

const addresses = (count: number): string => (count === 1 ? '1 address' : `${count} addresses`);
/** How many addresses will be invited, said as they are typed. */
export const countCopy = (count: number): string => addresses(count);

// A long paste can hold dozens of slips; the first few are enough to find them by.
const NAMED = 3;
/** The entries that are not addresses, before anything is sent. */
export function notValidCopy(invalid: readonly string[]): string {
  const named = invalid.slice(0, NAMED).join(', ');
  const more = invalid.length > NAMED ? ` and ${invalid.length - NAMED} more` : '';
  const lead =
    invalid.length === 1 ? '1 is not a valid address' : `${invalid.length} are not valid addresses`;
  return `${lead} and will not be invited: ${named}${more}`;
}

export const ROW_COPY: Readonly<Record<RowStatus, { label: string; tone: Tone }>> = {
  sent: { label: 'Invite sent', tone: 'success' },
  link: { label: 'Link to copy', tone: 'info' },
  failed: { label: 'Email failed', tone: 'error' },
  member: { label: 'Already a member', tone: 'neutral' },
  deactivated: { label: 'Deactivated', tone: 'warning' },
  invalid: { label: 'Not a valid address', tone: 'warning' },
};
/** What the "Deactivated" tag alone leaves unsaid: the way back, for the one who is asking. */
export const WAY_BACK: Readonly<Record<WayBack, string>> = {
  reactivate_then_invite:
    'This person is deactivated and never signed in. Reactivate them first, then invite them.',
  reactivate:
    'This person is deactivated. Reactivating them restores their access, so no invite is needed.',
  ask: 'This person is deactivated. Ask someone who can change them to reactivate them.',
};

export const COPY_LINK = 'Copy link';
export const LINK_COPIED = 'Copied';
export const RESEND = 'Resend';
export const FAILED_AGAIN =
  'The email failed again. This is a new link: the one before it no longer works.';
export const RESEND_INVITE = 'Resend invite';
export const SEND_INVITE = 'Send invite';
export const RESENDING = 'Sending';
export const CANCEL_INVITE = 'Cancel invite';
export const KEEP_INVITE = 'Keep invite';

/** When the invite a person holds went out, after "3 days ago" or a date. */
export const sentCopy = (when: string): string => `Sent ${when}`;
export const LINK_EXPIRED = 'Link expired';
/** The same in a list row, under a status that says nothing of an invite. */
export const invitedCopy = (when: string): string => `Invited ${when}`;
export const INVITE_EXPIRED = 'Invite expired';
export const NO_INVITE = 'No invite';
export const INVITE_SECTION = 'Invite';
export const INVITE_SECTION_ABOUT = 'This person has not signed in yet.';
export const SENT_LABEL = 'Sent';
export const WORKS_UNTIL = 'Link works until';
export const LINK_MADE = 'Link made';
export const EMAIL_LABEL = 'Email';
export const MAIL_ROW: Readonly<Record<'failed' | 'not_configured', string>> = {
  failed: 'Invite email failed',
  not_configured: 'Invite not emailed',
};
/** An invite whose mail did not go out, in two words and in a sentence. */
export const MAIL_LINE: Readonly<Record<'failed' | 'not_configured', string>> = {
  failed: 'Email failed',
  not_configured: 'Not emailed',
};
export const MAIL_ABOUT: Readonly<Record<'failed' | 'not_configured', string>> = {
  failed: 'The invite email could not be sent.',
  not_configured: `${MAIL_NOT_SET_UP}, so no invite was emailed.`,
};
export const MAIL_HELP: Readonly<Record<'failed' | 'not_configured', string>> = {
  failed: 'Send the invite again to try the email once more.',
  not_configured: 'Send the invite again to get a new link to copy.',
};
export const linkMadeCopy = (when: string): string => `${LINK_MADE} ${when}`;
export const NOT_INVITED_YET = 'This person has no invite.';
export const ranOutCopy = (when: string): string => `Link ran out ${when}`;
export const EXPIRED_HELP = 'Send the invite again to make a new link.';

export const menuLabel = (name: string): string => `Invite actions for ${name}`;
export const cancelTitle = (name: string): string => `Cancel the invite for ${name}?`;
export const CANCEL_MESSAGE =
  'Their invite link stops working and their account is deactivated. To bring them back, reactivate them first, then send the invite.';

export const resentCopy = (email: string): string => `Invite sent again to ${email}.`;
export const firstSentCopy = (email: string): string => `Invite sent to ${email}.`;
export const cancelledCopy = (email: string): string => `Invite for ${email} cancelled.`;
export const LINK_TITLE = 'Invite link';
/** `first`: they held no link before this one, so there is none to say has stopped working. */
export const linkAbout = (email: string, first: boolean): string =>
  first
    ? `Pass this link on to ${email}.`
    : `Pass this link on to ${email}. The link they had before no longer works.`;
export const LINK_BECAUSE: Readonly<Record<'not_configured' | 'failed', string>> = {
  not_configured: `${MAIL_NOT_SET_UP}, so nothing was sent.`,
  failed: 'The email could not be sent.',
};
export const LINK_LABEL = 'Invite link';
export const waitCopy = (time: string | null): string =>
  time === null
    ? 'An invite was sent less than a minute ago. Wait a moment before you send another.'
    : `An invite was sent less than a minute ago. You can send another at ${time}.`;

export const NOT_SENT =
  'This could not be sent. Check your connection, reload the page and try again.';
export const SIGNED_OUT = 'Your sign-in has changed. Reloading.';

export const NO_WEB_ADDRESS =
  "This site's web address is not set, so no invite link can be made. Whoever runs the server has to set it.";
const NONE_SENT = 'Something went wrong and no invites were sent. Try again.';
const NOT_CHANGED = 'Something went wrong and nothing was changed. Try again.';

/** Why sending the invites was refused. */
export const SEND_REFUSED: Readonly<Record<InviteReason, string>> = {
  not_allowed: 'You do not have permission to invite people with this role.',
  team_gone: 'This team no longer exists. Pick another one.',
  not_invited: NONE_SENT,
  gone: NONE_SENT,
  no_web_address: NO_WEB_ADDRESS,
  unreachable:
    'We did not get a clear answer from the server, so some invites may have been created. Check the list before you try again.',
  signed_out: SIGNED_OUT,
  failed: NONE_SENT,
};

/** Why one person's invite was not sent again or cancelled. */
export const INVITE_REFUSED: Readonly<Record<InviteReason, string>> = {
  not_allowed: 'You do not have permission to change this invite.',
  team_gone: NOT_CHANGED,
  not_invited: 'This person no longer has an invite. They may have signed in, or it was cancelled.',
  gone: 'This person is no longer in your organisation.',
  no_web_address: NO_WEB_ADDRESS,
  unreachable:
    'We did not get a clear answer from the server, so this may or may not have been done. Check the person before you try again.',
  signed_out: SIGNED_OUT,
  failed: NOT_CHANGED,
};

export const withReference = (text: string, requestId: string | null): string =>
  requestId ? `${text} Reference: ${requestId}` : text;
