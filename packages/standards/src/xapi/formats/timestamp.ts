export interface ParsedTimestamp {
  /** Milliseconds since 1970 UTC. A timestamp with no zone is read as UTC. */
  epochMs: number;
  hasZone: boolean;
  /** `Z`, or an offset of zero written with a plus sign. */
  isUtc: boolean;
  /** An offset of `-00:00`, which RFC 3339 4.3 reserves for "the local offset is unknown". */
  negativeZero: boolean;
}

// ISO 8601 combined date and time, extended or basic format, minutes or finer. The fraction may
// be as long as the sender likes: precision is the LRS's concern (xAPI Data 4.5).
const EXTENDED =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,30}))?)?(Z|[+-]\d{2}(?::?\d{2})?)?$/i;
const BASIC =
  /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(?:(\d{2})(?:[.,](\d{1,30}))?)?(Z|[+-]\d{2}(?:\d{2})?)?$/i;
const OFFSET = /^([+-])(\d{2}):?(\d{2})?$/;
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const FIRST_MONTH = 1;
const LAST_MONTH = 12;
const LAST_HOUR = 23;
const LAST_MINUTE = 59;
// 60 is a leap second.
const LAST_SECOND = 60;
const MILLISECOND_DIGITS = 3;

interface Fields {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  fraction: string;
  zone: string;
}

function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function fieldsOf(value: string): Fields | undefined {
  const match = EXTENDED.exec(value) ?? BASIC.exec(value);
  if (match === null) {
    return undefined;
  }
  const [, year, month, day, hour, minute, second, fraction, zone] = match;
  return {
    year: Number(year),
    month: Number(month),
    day: Number(day),
    hour: Number(hour),
    minute: Number(minute),
    second: Number(second ?? 0),
    fraction: fraction ?? '',
    zone: (zone ?? '').toUpperCase(),
  };
}

function inRange(fields: Fields): boolean {
  return (
    fields.month >= FIRST_MONTH &&
    fields.month <= LAST_MONTH &&
    fields.day >= 1 &&
    fields.day <= daysIn(fields.year, fields.month) &&
    fields.hour <= LAST_HOUR &&
    fields.minute <= LAST_MINUTE &&
    fields.second <= LAST_SECOND
  );
}

/** Minutes east of UTC, or undefined for an offset that is out of range. */
function offsetMinutes(zone: string): number | undefined {
  const match = OFFSET.exec(zone);
  if (match === null) {
    return 0;
  }
  const [, sign, hours, minutes] = match;
  const total = Number(hours) * MINUTES_PER_HOUR + Number(minutes ?? 0);
  if (Number(hours) > LAST_HOUR || Number(minutes ?? 0) > LAST_MINUTE) {
    return undefined;
  }
  return sign === '-' ? -total : total;
}

/** Reads an ISO 8601 timestamp (xAPI Data 4.5), or returns undefined when it is not one. */
export function parseTimestamp(value: string): ParsedTimestamp | undefined {
  const fields = fieldsOf(value);
  if (fields === undefined || !inRange(fields)) {
    return undefined;
  }
  const offset = offsetMinutes(fields.zone);
  if (offset === undefined) {
    return undefined;
  }
  const milliseconds = Number(fields.fraction.slice(0, MILLISECOND_DIGITS).padEnd(3, '0'));
  const local = Date.UTC(
    fields.year,
    fields.month - 1,
    fields.day,
    fields.hour,
    fields.minute,
    fields.second,
    milliseconds,
  );
  const negativeZero = fields.zone.startsWith('-') && offset === 0;
  return {
    epochMs: local - offset * MS_PER_MINUTE,
    hasZone: fields.zone !== '',
    isUtc: fields.zone === 'Z' || (offset === 0 && fields.zone.startsWith('+')),
    negativeZero,
  };
}

/** The timestamp as xAPI sends it: UTC, milliseconds, `Z`. */
export function formatTimestamp(epochMs: number): string {
  return new Date(epochMs).toISOString();
}
