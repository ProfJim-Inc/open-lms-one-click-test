const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
// From here on "34 days ago" is harder to place than the date.
const DATE_FROM_DAYS = 30;
const DATE = { day: 'numeric', month: 'short', year: 'numeric' } as const;

export type Clock = 'utc' | 'reader';

/** The calendar day a moment falls on, as a count of days. */
function dayOf(moment: Date, clock: Clock): number {
  const shift = clock === 'reader' ? moment.getTimezoneOffset() * MINUTE : 0;
  return Math.floor((moment.getTime() - shift) / DAY);
}

/** The day a person last learned: "Today", "Yesterday", "3 days ago", then the date. */
export function lastActiveDay(at: string, now: Date, clock: Clock): string {
  const moment = new Date(at);
  const days = dayOf(now, clock) - dayOf(moment, clock);
  if (days <= 0) {
    return 'Today';
  }
  if (days === 1) {
    return 'Yesterday';
  }
  if (days < DATE_FROM_DAYS) {
    return `${days} days ago`;
  }
  const timeZone = clock === 'utc' ? 'UTC' : undefined;
  return new Intl.DateTimeFormat('en-GB', { ...DATE, timeZone }).format(moment);
}
