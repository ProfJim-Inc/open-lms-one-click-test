// timeinterval(second,10,2), RTE 4.1.1.7: P[yY][mM][dD][T[hH][mM][s[.s]S]].
const DURATION =
  /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)(?:\.(\d{1,2}))?S)?)?$/;

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;
// A year is taken as 365 days and a month as a twelfth of that. Content rarely sends either.
const YEAR = 31_536_000;
const MONTH = 2_628_000;
const HUNDREDTHS = 100;
const ZERO = 'PT0S';
// Far longer than a duration needs, and it keeps a hostile one small.
const LENGTH = 64;
// The longest time that still counts exactly. Sums stop here.
const MOST = Number.MAX_SAFE_INTEGER;

function count(digits: string | undefined): number {
  return digits === undefined ? 0 : Number(digits);
}

/** The duration in hundredths of a second, so sums stay exact. */
function hundredths(value: string): number | undefined {
  const unreadable = value.length > LENGTH || value.endsWith('P') || value.endsWith('T');
  const match = unreadable ? null : DURATION.exec(value);
  if (match === null) {
    return undefined;
  }
  const [, years, months, days, hours, minutes, seconds, fraction] = match;
  const whole =
    count(years) * YEAR +
    count(months) * MONTH +
    count(days) * DAY +
    count(hours) * HOUR +
    count(minutes) * MINUTE +
    count(seconds);
  const total = whole * HUNDREDTHS + count(fraction?.padEnd(2, '0'));
  return Number.isSafeInteger(total) ? total : undefined;
}

/** Seconds in a duration, or undefined when the text is not a timeinterval. */
export function parseDuration(value: string): number | undefined {
  const total = hundredths(value);
  return total === undefined ? undefined : total / HUNDREDTHS;
}

export function isDuration(value: string): boolean {
  return hundredths(value) !== undefined;
}

/** Seconds in a duration. Text that is not a timeinterval counts as zero. */
export function durationToSeconds(value: string): number {
  return parseDuration(value) ?? 0;
}

function fromHundredths(total: number): string {
  const hours = Math.floor(total / (HOUR * HUNDREDTHS));
  const minutes = Math.floor(total / (MINUTE * HUNDREDTHS)) % MINUTE;
  const seconds = (total % (MINUTE * HUNDREDTHS)) / HUNDREDTHS;
  const text =
    (hours > 0 ? `${hours}H` : '') +
    (minutes > 0 ? `${minutes}M` : '') +
    (seconds > 0 ? `${seconds}S` : '');
  return text === '' ? ZERO : `PT${text}`;
}

/**
 * Writes seconds as a timeinterval in hours, minutes and seconds, to a hundredth of a second.
 * A negative time or one that is not a number is zero, and a time too long to count exactly is
 * the longest that can be.
 */
export function formatDuration(seconds: number): string {
  // A part that is not above zero is left out, which covers a negative time and NaN.
  return fromHundredths(Math.min(MOST, Math.round(seconds * HUNDREDTHS)));
}

/**
 * The sum of two durations. Text that is not a timeinterval counts as zero. A sum too long to
 * count exactly stops at the longest time that can be, so a total is never lost.
 */
export function addDurations(first: string, second: string): string {
  return fromHundredths(Math.min(MOST, (hundredths(first) ?? 0) + (hundredths(second) ?? 0)));
}
