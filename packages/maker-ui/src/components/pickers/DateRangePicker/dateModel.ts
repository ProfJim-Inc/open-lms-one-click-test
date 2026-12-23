/** A calendar day as `YYYY-MM-DD`; string order is date order. */
export type IsoDate = string;

/** First day of the week: 0 Sunday … 6 Saturday. */
export type WeekStart = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Inclusive day range. */
export interface DateRange {
  start: IsoDate;
  end: IsoDate;
}

export interface IsoParts {
  year: number;
  /** 0-based month. */
  month: number;
  day: number;
}

const DAY_MS = 86_400_000;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (n: number, width = 2): string => String(n).padStart(width, '0');

// Maths runs on UTC midnights so daylight-saving shifts never move a day.
function utc(iso: IsoDate): Date {
  const { year, month, day } = isoParts(iso);
  return new Date(Date.UTC(year, month, day));
}

function fromUtc(date: Date): IsoDate {
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function isoParts(iso: IsoDate): IsoParts {
  const [year = 0, month = 1, day = 1] = iso.split('-').map(Number);
  return { year, month: month - 1, day };
}

/** ISO date for a year, 0-based month and day; overflow rolls into the next month or year. */
export function fromParts(year: number, month: number, day: number): IsoDate {
  return fromUtc(new Date(Date.UTC(year, month, day)));
}

/** A real `YYYY-MM-DD` calendar day. */
export function isIsoDate(text: string): boolean {
  const match = ISO.exec(text);
  return (
    match !== null && fromParts(Number(match[1]), Number(match[2]) - 1, Number(match[3])) === text
  );
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  return fromUtc(new Date(utc(iso).getTime() + days * DAY_MS));
}

/** Same day `months` later, clamped to the target month's last day. */
export function addMonths(iso: IsoDate, months: number): IsoDate {
  const { year, month, day } = isoParts(iso);
  const target = new Date(Date.UTC(year, month + months, 1));
  const last = daysInMonth(target.getUTCFullYear(), target.getUTCMonth());
  return fromParts(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, last));
}

/** 0 Sunday … 6 Saturday. */
export function weekday(iso: IsoDate): number {
  return utc(iso).getUTCDay();
}

export function startOfWeek(iso: IsoDate, weekStart: WeekStart): IsoDate {
  return addDays(iso, -((weekday(iso) - weekStart + 7) % 7));
}

export function endOfWeek(iso: IsoDate, weekStart: WeekStart): IsoDate {
  return addDays(startOfWeek(iso, weekStart), 6);
}

export function startOfMonth(iso: IsoDate): IsoDate {
  return `${iso.slice(0, 7)}-01`;
}

export function sameMonth(a: IsoDate, b: IsoDate): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

/** Six full weeks covering the month, so the grid height never jumps. */
export function monthGrid(year: number, month: number, weekStart: WeekStart): IsoDate[][] {
  const first = startOfWeek(fromParts(year, month, 1), weekStart);
  return Array.from({ length: 6 }, (_, row) =>
    Array.from({ length: 7 }, (__, col) => addDays(first, row * 7 + col)),
  );
}

/** `iso` held between `min` and `max` (either may be absent). */
export function clampDate(iso: IsoDate, min?: IsoDate, max?: IsoDate): IsoDate {
  if (min !== undefined && iso < min) {
    return min;
  }
  return max !== undefined && iso > max ? max : iso;
}

/** Days in an inclusive range. */
export function dayCount({ start, end }: DateRange): number {
  return Math.round((utc(end).getTime() - utc(start).getTime()) / DAY_MS) + 1;
}

/** Today's local calendar day. */
export function todayIso(now: Date = new Date()): IsoDate {
  return fromParts(now.getFullYear(), now.getMonth(), now.getDate());
}
