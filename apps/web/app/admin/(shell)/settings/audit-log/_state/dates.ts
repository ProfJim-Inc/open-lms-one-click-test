import type { DateRange } from '@open-lms/maker-ui';

const pad = (n: number): string => String(n).padStart(2, '0');
const dayOf = (at: Date): string =>
  `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;

// The start of a local day, `later` days on. Built from its parts, so a clock change is right.
function startOf(day: string, later = 0): Date {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date + later);
}

export interface TimeRange {
  /** Inclusive start and exclusive end, as the API takes them. */
  from: string;
  to: string;
}

/** Whole days where the reader is, as moments the API compares. The end day is included. */
export const toTimes = ({ start, end }: DateRange): TimeRange => ({
  from: startOf(start).toISOString(),
  to: startOf(end, 1).toISOString(),
});

/**
 * The days a range of moments covers where the reader is. Without an end it runs to today, since
 * nothing is newer; null without a start.
 */
export function toDays(
  from: string | null,
  to: string | null,
  now: Date = new Date(),
): DateRange | null {
  if (from === null) {
    return null;
  }
  if (to === null) {
    return { start: dayOf(new Date(from)), end: dayOf(now) };
  }
  // The end is exclusive, so the last moment inside it decides the last day.
  return { start: dayOf(new Date(from)), end: dayOf(new Date(new Date(to).getTime() - 1)) };
}

/** Today and the six days before it. */
export function lastWeek(now: Date = new Date()): TimeRange {
  const today = dayOf(now);
  return { from: startOf(today, -6).toISOString(), to: startOf(today, 1).toISOString() };
}

// A day more than a week, for a week in which the clocks change.
const ABOUT_A_WEEK_MS = 8 * 24 * 60 * 60 * 1000;

/** True when both ends are set and at most about a week apart. */
export const isWithinWeek = ({ from, to }: { from: string | null; to: string | null }): boolean =>
  from !== null && to !== null && Date.parse(to) - Date.parse(from) <= ABOUT_A_WEEK_MS;
