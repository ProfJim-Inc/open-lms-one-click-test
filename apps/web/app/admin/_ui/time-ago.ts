const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const dayOf = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** "12 min ago", "3 h ago", "Yesterday", then the day, by the reader's own clock. */
export function timeAgo(at: string, now: Date): string {
  const then = new Date(at);
  const passed = now.getTime() - then.getTime();
  if (passed < MINUTE) {
    return 'Just now';
  }
  if (passed < HOUR) {
    return `${Math.floor(passed / MINUTE)} min ago`;
  }
  if (dayOf(then) === dayOf(now)) {
    return `${Math.floor(passed / HOUR)} h ago`;
  }
  if (Math.round((dayOf(now) - dayOf(then)) / (24 * HOUR)) === 1) {
    return 'Yesterday';
  }
  const sameYear = then.getFullYear() === now.getFullYear();
  return then.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: sameYear ? undefined : 'numeric',
  });
}
