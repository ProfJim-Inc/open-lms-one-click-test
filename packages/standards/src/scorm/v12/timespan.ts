// Wider than CMITimespan on purpose: an accumulated total may need more than four hour digits.
const STORED_TIMESPAN = /^(\d{2,}):(\d{2}):(\d{2})(?:\.(\d{1,2}))?$/;

const HUNDREDTHS_PER_SECOND = 100;
const HUNDREDTHS_PER_MINUTE = 60 * HUNDREDTHS_PER_SECOND;
const HUNDREDTHS_PER_HOUR = 60 * HUNDREDTHS_PER_MINUTE;

/** Returns the length of time in hundredths of a second, or undefined when it cannot be read. */
export function parseTimespan(value: string): number | undefined {
  const match = STORED_TIMESPAN.exec(value);
  if (match === null) {
    return undefined;
  }
  const [, hours, minutes, seconds, fraction = ''] = match;
  return (
    Number(hours) * HUNDREDTHS_PER_HOUR +
    Number(minutes) * HUNDREDTHS_PER_MINUTE +
    Number(seconds) * HUNDREDTHS_PER_SECOND +
    Number(fraction.padEnd(2, '0'))
  );
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatTimespan(hundredths: number): string {
  const hours = Math.floor(hundredths / HUNDREDTHS_PER_HOUR);
  const minutes = Math.floor((hundredths % HUNDREDTHS_PER_HOUR) / HUNDREDTHS_PER_MINUTE);
  const seconds = Math.floor((hundredths % HUNDREDTHS_PER_MINUTE) / HUNDREDTHS_PER_SECOND);
  const fraction = hundredths % HUNDREDTHS_PER_SECOND;
  const paddedHours = String(hours).padStart(4, '0');
  return `${paddedHours}:${twoDigits(minutes)}:${twoDigits(seconds)}.${twoDigits(fraction)}`;
}

const LONGEST_CMI_TIMESPAN = '9999:59:59.99';

/** CMITimespan has four hour digits at most, so a longer stored total is served as the maximum. */
export function asCmiTimespan(value: string): string {
  const longest = parseTimespan(LONGEST_CMI_TIMESPAN) ?? 0;
  return (parseTimespan(value) ?? 0) > longest ? LONGEST_CMI_TIMESPAN : value;
}

export function addTimespans(first: string, second: string): string {
  return formatTimespan((parseTimespan(first) ?? 0) + (parseTimespan(second) ?? 0));
}

export function timespanToSeconds(value: string): number {
  return (parseTimespan(value) ?? 0) / HUNDREDTHS_PER_SECOND;
}
