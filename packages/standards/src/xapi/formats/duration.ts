const SECONDS: Readonly<Record<string, number>> = {
  // A year is taken as 365 days and a month as a twelfth of that, as for SCORM 2004.
  Y: 31_536_000,
  M: 2_628_000,
  W: 604_800,
  D: 86_400,
  TH: 3600,
  TM: 60,
  TS: 1,
};
const DATE_UNITS = 'YMWD';
const TIME_UNITS = 'HMS';
const COMPONENT = /(\d+(?:[.,]\d+)?)([A-Z])/y;
const CENTISECONDS = 100;

interface Component {
  unit: string;
  amount: number;
  fractional: boolean;
}

/** Reads `<number><unit>` pairs in the order `units` gives, each unit at most once. */
function components(text: string, units: string, prefix: string): Component[] | undefined {
  const found: Component[] = [];
  let order = -1;
  COMPONENT.lastIndex = 0;
  while (COMPONENT.lastIndex < text.length) {
    const match = COMPONENT.exec(text);
    const position = match === null ? -1 : units.indexOf(match[2] ?? '');
    if (match === null || position <= order) {
      return undefined;
    }
    order = position;
    const number = (match[1] ?? '').replace(',', '.');
    found.push({
      unit: prefix + (match[2] ?? ''),
      amount: Number(number),
      fractional: number.includes('.'),
    });
  }
  return found;
}

function split(value: string): Component[] | undefined {
  if (!value.startsWith('P')) {
    return undefined;
  }
  const [datePart = '', timePart, extra] = value.slice(1).split('T');
  if (extra !== undefined || timePart === '') {
    return undefined;
  }
  const date = components(datePart, DATE_UNITS, '');
  const time = timePart === undefined ? [] : components(timePart, TIME_UNITS, 'T');
  if (date === undefined || time === undefined) {
    return undefined;
  }
  return [...date, ...time];
}

function wellFormed(parts: readonly Component[]): boolean {
  const weeks = parts.some((part) => part.unit === 'W');
  // Only the smallest component may have a decimal fraction (ISO 8601 4.4.3.2).
  const fractionBeforeEnd = parts.slice(0, -1).some((part) => part.fractional);
  return parts.length > 0 && !fractionBeforeEnd && (!weeks || parts.length === 1);
}

/**
 * Reads an ISO 8601 duration in the format of ISO 8601:2004 4.4.3.2 (xAPI Data 4.6) and returns
 * it in seconds, or undefined when it is not one. Weeks stand alone, as xAPI 4.6 shows. Years and
 * months are approximate. A duration too long for a finite number is refused too, so sums of
 * durations stay finite.
 */
export function parseDuration(value: string): number | undefined {
  const parts = split(value);
  if (parts === undefined || !wellFormed(parts)) {
    return undefined;
  }
  const seconds = parts.reduce((total, part) => total + part.amount * (SECONDS[part.unit] ?? 0), 0);
  return Number.isFinite(seconds) ? seconds : undefined;
}

/** Seconds as an xAPI duration with at most hundredths of a second (xAPI Data 4.6). */
export function formatDuration(seconds: number): string {
  const centiseconds = Math.max(0, Math.round(seconds * CENTISECONDS));
  const whole = Math.floor(centiseconds / CENTISECONDS);
  const rest = centiseconds % CENTISECONDS;
  return rest === 0 ? `PT${whole}S` : `PT${whole}.${String(rest).padStart(2, '0')}S`;
}
