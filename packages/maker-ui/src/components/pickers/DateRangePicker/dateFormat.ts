import { addDays, fromParts, isoParts } from './dateModel';
import type { DateRange, IsoDate, WeekStart } from './dateModel';

export interface WeekdayName {
  short: string;
  long: string;
}

const cache = new Map<string, Intl.DateTimeFormat>();

// Formatters run in UTC because ISO days are UTC midnights in the model.
function formatter(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = `${locale ?? ''}|${JSON.stringify(options)}`;
  let format = cache.get(key);
  if (!format) {
    // Gregorian always, like the grid maths; the locale still sets language and digits.
    format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC', calendar: 'gregory' });
    cache.set(key, format);
  }
  return format;
}

function asDate(iso: IsoDate): Date {
  const { year, month, day } = isoParts(iso);
  return new Date(Date.UTC(year, month, day));
}

/** "November 2026". */
export function monthTitle(iso: IsoDate, locale?: string): string {
  return formatter(locale, { month: 'long', year: 'numeric' }).format(asDate(iso));
}

/** Seven weekday names from `weekStart`. */
export function weekdayHeaders(locale: string | undefined, weekStart: WeekStart): WeekdayName[] {
  // 2026-11-01 is a Sunday, so day n of that week is weekday n.
  const sunday = fromParts(2026, 10, 1);
  return Array.from({ length: 7 }, (_, i) => {
    const date = asDate(addDays(sunday, (weekStart + i) % 7));
    return {
      short: formatter(locale, { weekday: 'short' }).format(date),
      long: formatter(locale, { weekday: 'long' }).format(date),
    };
  });
}

/** Full accessible name of a day: "Sunday, 1 November 2026". */
export function dayLabel(iso: IsoDate, locale?: string): string {
  const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } as const;
  return formatter(locale, options).format(asDate(iso));
}

/** The day number in the locale's digits. */
export function dayNumber(iso: IsoDate, locale?: string): string {
  return formatter(locale, { day: 'numeric' }).format(asDate(iso));
}

const RANGE_DASH = /\s*–\s*/u;

/**
 * The same range text on every ICU build (the server's and the browser's differ, which broke hydration):
 * plain spaces, a tight dash after a lone number ("1–30 Nov 2026"), a spaced one otherwise.
 */
export function normalizeRangeText(text: string): string {
  const plain = text.replace(/\s/gu, ' ');
  const [left, ...rest] = plain.split(RANGE_DASH);
  if (left === undefined || rest.length === 0) {
    return plain;
  }
  const dash = left.trim().includes(' ') ? ' – ' : '–';
  return `${left.trim()}${dash}${rest.join(' – ').trim()}`;
}

/** Compact range text: "1–30 Nov 2026". */
export function formatRange({ start, end }: DateRange, locale?: string): string {
  const format = formatter(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  return normalizeRangeText(format.formatRange(asDate(start), asDate(end)));
}
