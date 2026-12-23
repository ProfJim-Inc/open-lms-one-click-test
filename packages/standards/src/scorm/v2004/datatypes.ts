// The data types of RTE 4.1.1.7. Lengths (SPMs) are applied where a value is stored.

// Each character can be read one way only, so a long wrong value is refused in one pass.
const REAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
// real(10,7) has seven significant digits. Fifty characters is far more than a number needs.
const REAL_LENGTH = 50;

/**
 * real(10,7): a decimal number. Exponent form is accepted, because it is what String() gives
 * content for a very small or very large number.
 */
export function isReal(value: string): boolean {
  return value.length <= REAL_LENGTH && REAL.test(value) && Number.isFinite(Number(value));
}

export function isRealInRange(value: string, min: number, max: number): boolean {
  return isReal(value) && Number(value) >= min && Number(value) <= max;
}

// YYYY[-MM[-DD[Thh[:mm[:ss[.s[TZD]]]]]]]. A time zone is accepted after the seconds, with or
// without a fraction.
const TIMESTAMP =
  /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T(\d{2})(?::(\d{2})(?::(\d{2})(?:\.\d{1,2})?(?:Z|[+-](\d{2})(?::(\d{2}))?)?)?)?)?)?)?$/;
const FIRST_YEAR = 1970;
const LAST_YEAR = 2038;
const LAST_HOUR = 23;
const LAST_MINUTE = 59;
const MONTHS = 12;

function within(digits: string | undefined, min: number, max: number): boolean {
  return digits === undefined || (Number(digits) >= min && Number(digits) <= max);
}

function daysIn(year: number, month: number): number {
  // Day 0 of the next month is the last day of this one.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** time(second,10,0): a point in time from 1970 to 2038, to a hundredth of a second at most. */
export function isTimestamp(value: string): boolean {
  const match = TIMESTAMP.exec(value);
  if (match === null) {
    return false;
  }
  const [, year, month, day, hour, minute, second, zoneHour, zoneMinute] = match;
  const lastDay = daysIn(Number(year), Number(month ?? '1'));
  const checks: [string | undefined, number, number][] = [
    [year, FIRST_YEAR, LAST_YEAR],
    [month, 1, MONTHS],
    [day, 1, lastDay],
    [hour, 0, LAST_HOUR],
    [minute, 0, LAST_MINUTE],
    [second, 0, LAST_MINUTE],
    [zoneHour, 0, LAST_HOUR],
    [zoneMinute, 0, LAST_MINUTE],
  ];
  return checks.every(([digits, min, max]) => within(digits, min, max));
}

// A two or three letter language code, or "i" or "x" with a subcode, then subcodes of two to
// eight characters.
const LANGUAGE = /^(?:[a-z]{2,3}|[ix](?=-))(?:-[a-z0-9]{2,8})*$/i;
// The SPM of language_type.
const LANGUAGE_LENGTH = 250;

/** language_type. An empty string is not a language; elements that allow it say so. */
export function isLanguage(value: string): boolean {
  return value.length <= LANGUAGE_LENGTH && LANGUAGE.test(value);
}

const LANGUAGE_DELIMITER = /^\{lang=([^}]*)\}/;

export interface Localized {
  /** The language named by a leading `{lang=...}`, or null when there is none. */
  lang: string | null;
  text: string;
}

/**
 * localized_string_type: text with an optional `{lang=...}` in front. Undefined when the
 * delimiter is there and does not name a language.
 */
export function splitLocalized(value: string): Localized | undefined {
  const match = LANGUAGE_DELIMITER.exec(value);
  if (match === null) {
    return { lang: null, text: value };
  }
  const lang = match[1] ?? '';
  return isLanguage(lang) ? { lang, text: value.slice(match[0].length) } : undefined;
}

// The characters RFC 3986 allows in a URI, percent escapes, and any character outside ASCII
// that is not a space or a control character, because content builds ids from text in the
// learner's language. Square brackets are left out: a URI has them only around an IP address,
// and the response patterns use them as separators.
const IDENTIFIER =
  /^(?:[A-Za-z0-9\-._~:/?#@!$&'()*+,;=]|%[0-9A-Fa-f]{2}|[^\p{ASCII}\p{Cc}\p{Cs}\s])+$/u;

// RFC 3986 section 3.2.2: an IPv6 host in square brackets, right after "//" and any user
// information. It holds a colon and at least two characters, so never a response separator.
const IP_HOST =
  /^((?:[A-Za-z][A-Za-z0-9+.-]*:)?\/\/(?:[^/?#@[\]]*@)?)\[(?=[^\]]{2})[0-9A-Fa-f.]*:[0-9A-Fa-f:.]*\]/;

/**
 * long_identifier_type and short_identifier_type: a URI, which also covers plain names such
 * as "question_1". Never empty, no white space, and one fragment at most.
 */
export function isIdentifier(value: string): boolean {
  const rest = value.replace(IP_HOST, (_host, before: string) => `${before}h`);
  return IDENTIFIER.test(rest) && rest.indexOf('#') === rest.lastIndexOf('#');
}
