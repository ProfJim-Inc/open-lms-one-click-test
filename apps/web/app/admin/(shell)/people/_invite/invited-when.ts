import {
  INVITE_EXPIRED,
  invitedCopy,
  linkMadeCopy,
  MAIL_ABOUT,
  MAIL_ROW,
  ranOutCopy,
  sentCopy,
} from '../_copy/invites';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// From here on "34 days ago" is harder to place than the date.
const DATE_FROM_DAYS = 30;
const LOCALE = 'en-GB';
const DAY_PARTS = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const TIME_PARTS = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const day = new Intl.DateTimeFormat(LOCALE, DAY_PARTS);

/** How long ago an invite went out, to follow "Invited": "3 days ago", "yesterday", "just now". */
export function sinceInvited(sentAt: string, now: Date): string {
  const sent = Date.parse(sentAt);
  if (Number.isNaN(sent)) {
    return '';
  }
  const ago = now.getTime() - sent;
  if (ago < MINUTE) {
    return 'just now';
  }
  if (ago < HOUR) {
    return relative.format(-Math.floor(ago / MINUTE), 'minute');
  }
  if (ago < DAY) {
    return relative.format(-Math.floor(ago / HOUR), 'hour');
  }
  const days = Math.floor(ago / DAY);
  return days < DATE_FROM_DAYS ? relative.format(-days, 'day') : `on ${day.format(sent)}`;
}

/** The day and time in full. `timeZone` is left out in the browser, which knows the reader's own. */
export function exactDate(at: string, timeZone?: string): string {
  const shape = new Intl.DateTimeFormat(LOCALE, { ...DAY_PARTS, ...TIME_PARTS, timeZone });
  const text = shape.format(new Date(at));
  return timeZone === 'UTC' ? `${text} UTC` : text;
}

/** An invite stays on a person after its link ran out, so that it can be sent again. */
export const isExpired = (expiresAt: string, now: Date): boolean =>
  Date.parse(expiresAt) <= now.getTime();

/** A time later today, to the second: a wait of under a minute ends within the minute shown. */
export const clockTime = (at: string, timeZone?: string): string =>
  new Intl.DateTimeFormat(LOCALE, { ...TIME_PARTS, second: '2-digit', timeZone }).format(
    new Date(at),
  );

/** What a list row says about the invite a person holds: one short line, and what is behind it. */
export interface InviteLine {
  text: string;
  exact: string;
  /** The person cannot use it as things are: no mail went out, or the link ran out. */
  problem: boolean;
}

interface InviteNow {
  sentAt: string;
  expiresAt: string;
  mail: 'sent' | 'failed' | 'not_configured';
}

/**
 * Worked out where `now` is known once (the server), so the first paint and every later one read
 * the same. The exact times are in UTC for the same reason.
 */
export function inviteLine(invite: InviteNow, now: Date): InviteLine {
  const made = exactDate(invite.sentAt, 'UTC');
  if (isExpired(invite.expiresAt, now)) {
    const ranOut = ranOutCopy(exactDate(invite.expiresAt, 'UTC'));
    return { text: INVITE_EXPIRED, exact: `${sentCopy(made)}. ${ranOut}.`, problem: true };
  }
  if (invite.mail === 'sent') {
    const text = invitedCopy(sinceInvited(invite.sentAt, now));
    return { text, exact: sentCopy(made), problem: false };
  }
  const exact = `${MAIL_ABOUT[invite.mail]} ${linkMadeCopy(made)}.`;
  return { text: MAIL_ROW[invite.mail], exact, problem: true };
}
