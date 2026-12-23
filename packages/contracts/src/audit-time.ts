const TIME =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(?:Z|([+-])(\d{2}):(\d{2}))$/;
const CURSOR_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const daysIn = (year: number, month: number) =>
  month === 2 && isLeap(year) ? 29 : DAYS[month - 1];

function isRealDate([year, month, day, hour, minute, second]: number[]): boolean {
  const dateOk = year >= 1970 && month >= 1 && month <= 12 && day >= 1;
  return dateOk && day <= daysIn(year, month) && hour <= 23 && minute <= 59 && second <= 59;
}

// Minutes east of UTC, or undefined for an offset no place has.
function offsetOf(sign: string | undefined, hours: string, minutes: string): number | undefined {
  if (sign === undefined) {
    return 0;
  }
  const [h, m] = [Number(hours), Number(minutes)];
  return h > 14 || m > 59 ? undefined : (sign === '-' ? -1 : 1) * (h * 60 + m);
}

// Checked by hand, not with `Date`: it reads years 0 to 99 as 1900 to 1999 and keeps no microseconds.
function instantOf(text: string): { ms: number; micros: number } | undefined {
  const match = TIME.exec(text);
  if (!match) {
    return undefined;
  }
  const fields = match.slice(1, 7).map(Number);
  const offset = offsetOf(match[8], match[9], match[10]);
  if (!isRealDate(fields) || offset === undefined) {
    return undefined;
  }
  const [year, month, day, hour, minute, second] = fields;
  const fraction = Number((match[7] ?? '').padEnd(6, '0'));
  const ms = Date.UTC(year, month - 1, day, hour, minute, second) - offset * 60_000;
  return { ms: ms + Math.floor(fraction / 1000), micros: fraction % 1000 };
}

/** A real date and time from 1970 on, with an offset. */
export const isTime = (text: string): boolean => instantOf(text) !== undefined;

/** Whether `a` is a later instant than `b`; both must be times this module accepts. */
export function laterThan(a: string, b: string): boolean {
  const [x, y] = [instantOf(a), instantOf(b)];
  if (!x || !y) {
    throw new Error('laterThan: not a time');
  }
  return x.ms === y.ms ? x.micros > y.micros : x.ms > y.ms;
}

/** The form a page's last row is handed out in: UTC, microseconds, and a real date. */
export const isCursorTime = (text: string): boolean =>
  CURSOR_TIME.test(text) && instantOf(text) !== undefined;
