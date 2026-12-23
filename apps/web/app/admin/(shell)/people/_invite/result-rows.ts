import type { InviteResult } from '@open-lms/contracts';
import { FAILED_AGAIN, NO_EMAIL_SENT } from '../_copy/invites';
import type { Resent } from './resend-outcome';

/** What one line of the results says. */
export type RowStatus = 'sent' | 'link' | 'failed' | 'member' | 'deactivated' | 'invalid';

/** How a deactivated person comes back, by whether they signed in before and who is asking. */
export type WayBack = 'reactivate_then_invite' | 'reactivate' | 'ask';

export interface ResultRow {
  /** The address as stored, or as typed when it is not one. */
  email: string;
  status: RowStatus;
  /** Only for a deactivated person. */
  wayBack: WayBack | null;
  /** A link to pass on by hand; only there when no mail went out. */
  link: string | null;
  /** Who to send again to; only where sending again can help. */
  personId: string | null;
  /** How the last try to send again ended, when it did not simply work. */
  note: string | null;
}

/** Someone has the address; a deactivated one is told apart, because there is a way on for them. */
const knownAs = ({ deactivated }: InviteResult): RowStatus =>
  deactivated ? 'deactivated' : 'member';

function statusOf(result: InviteResult): RowStatus {
  const { outcome, mail } = result;
  if (outcome !== 'invited') {
    return outcome === 'invalid' ? 'invalid' : knownAs(result);
  }
  if (mail === 'failed') {
    return 'failed';
  }
  return mail === 'not_configured' ? 'link' : 'sent';
}

/**
 * Reactivating someone who signed in before gives their access back, and there is no invite to
 * send. Never advice the one asking may be unable to follow: an answer that does not say they
 * may change the person is read as one that says they may not.
 */
function wayBackOf({ deactivated, hasSignedIn, canReactivate }: InviteResult): WayBack | null {
  if (!deactivated) {
    return null;
  }
  if (!canReactivate) {
    return 'ask';
  }
  return hasSignedIn ? 'reactivate' : 'reactivate_then_invite';
}

export function rowOf(result: InviteResult): ResultRow {
  const status = statusOf(result);
  return {
    email: result.email,
    status,
    wayBack: wayBackOf(result),
    link: result.link ?? null,
    personId: status === 'failed' ? (result.personId ?? null) : null,
    note: null,
  };
}

const count = (results: readonly InviteResult[], status: RowStatus): number =>
  results.filter((result) => statusOf(result) === status).length;

/** True when the install has no email configured: nothing went out to anyone. */
export const mailNotSetUp = (results: readonly InviteResult[]): boolean =>
  results.some((result) => result.mail === 'not_configured');

/** True when the send added at least one person, who is new to the organisation. */
export const anyInvited = (results: readonly InviteResult[]): boolean =>
  results.some((result) => result.outcome === 'invited');

/** True when new people still need an account to sign in with: none was made for them here. */
export const needsAccount = (results: readonly InviteResult[], makesAccounts?: boolean): boolean =>
  makesAccounts !== true && anyInvited(results);

/** One line for the whole send: "3 invited, 1 already a member". */
export function summaryOf(results: readonly InviteResult[]): string {
  const members = count(results, 'member');
  const parts: [number, string][] = [
    [results.filter((result) => result.outcome === 'invited').length, 'invited'],
    [members, members === 1 ? 'already a member' : 'already members'],
    [count(results, 'deactivated'), 'deactivated'],
    [count(results, 'invalid'), 'not valid'],
  ];
  const said = parts.filter(([total]) => total > 0).map(([total, what]) => `${total} ${what}`);
  if (said.length === 0) {
    return 'No one was invited';
  }
  // Mail that is not set up sends nothing to anyone, which the count alone does not say.
  return mailNotSetUp(results) ? `${said.join(', ')}. ${NO_EMAIL_SENT}` : said.join(', ');
}

/** True when a line holds a link, which is shown here and nowhere else. */
export const hasLinks = (rows: readonly ResultRow[]): boolean =>
  rows.some((row) => row.link !== null);

/** The line after its invite was sent again. A new link replaces the old one, which stopped working. */
export function afterResend(row: ResultRow, outcome: Resent): ResultRow {
  if (outcome.kind === 'said') {
    return { ...row, note: outcome.text };
  }
  if (outcome.kind === 'sent') {
    return { ...row, status: 'sent', link: null, personId: null, note: null };
  }
  return outcome.because === 'failed'
    ? { ...row, status: 'failed', link: outcome.link, note: FAILED_AGAIN }
    : { ...row, status: 'link', link: outcome.link, personId: null, note: null };
}
