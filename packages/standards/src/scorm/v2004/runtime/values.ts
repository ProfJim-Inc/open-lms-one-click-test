import { isIdentifier, isLanguage, isReal, isTimestamp, splitLocalized } from '../datatypes.js';
import { isDuration } from '../duration.js';
import { ERROR } from './errors.js';
import { TEXT } from './limits.js';

/** A value as it will be stored, with a note for GetDiagnostic when it was cut. */
export interface Kept {
  value: string;
  note: string;
}

export type Mismatch = typeof ERROR.typeMismatch | typeof ERROR.outOfRange;

/** Checks a value content sent. Gives the value to store, or the error code that refuses it. */
export type Reader = (value: string) => Kept | Mismatch;

export function kept(value: string): Kept {
  return { value, note: '' };
}

function isPair(value: string, at: number): boolean {
  const high = value.charCodeAt(at);
  const low = value.charCodeAt(at + 1);
  return high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff;
}

/**
 * Where the first `limit` characters of a text end. An SPM counts characters (RTE 4.1.1.7), and
 * a character outside the basic plane takes two UTF-16 code units in JavaScript.
 */
function endOfCharacters(value: string, limit: number): number {
  let end = 0;
  for (let count = 0; count < limit && end < value.length; count += 1) {
    end += isPair(value, end) ? 2 : 1;
  }
  return end;
}

const LAST_OF_BASIC_PLANE = 0xffff;
const HIGH_SURROGATE = /[\uD800-\uDBFF]/;

/** How many characters a text has. */
export function charactersIn(value: string): number {
  // Most text has no pairs, and the pattern says so far faster than the loop.
  if (!HIGH_SURROGATE.test(value)) {
    return value.length;
  }
  let count = 0;
  for (let at = 0; at < value.length; count += 1) {
    at += (value.codePointAt(at) ?? 0) > LAST_OF_BASIC_PLANE ? 2 : 1;
  }
  return count;
}

/** True when a text has more than `limit` characters. */
export function isLongerThan(value: string, limit: number): boolean {
  return value.length > limit && endOfCharacters(value, limit) < value.length;
}

/** Cuts text at a limit of characters, never through the middle of one. */
export function cut(value: string, limit: number): Kept {
  const end = value.length <= limit ? value.length : endOfCharacters(value, limit);
  if (end === value.length) {
    return kept(value);
  }
  return {
    value: value.slice(0, end),
    note: `the value was longer than the ${limit} characters this LMS keeps, and was cut`,
  };
}

/** characterstring: anything, kept up to a limit. */
export function text(limit: number): Reader {
  return (value) => cut(value, limit);
}

/** real(10,7), with the ends of the range included. */
export function real(min = -Infinity, max = Infinity): Reader {
  return (value) => {
    if (!isReal(value)) {
      return ERROR.typeMismatch;
    }
    return Number(value) < min || Number(value) > max ? ERROR.outOfRange : kept(value);
  };
}

function matching(test: (value: string) => boolean): Reader {
  return (value) => (test(value) ? kept(value) : ERROR.typeMismatch);
}

export function oneOf(values: readonly string[]): Reader {
  return matching((value) => values.includes(value));
}

export const duration: Reader = matching(isDuration);
export const timestamp: Reader = matching(isTimestamp);

/** language_type, or an empty string where the element allows one. */
export const languageOrEmpty: Reader = matching(
  (value) => value === '' || (isLanguage(value) && value.length <= TEXT.language),
);

/** localized_string_type: the limit applies to the text, not to the `{lang=...}` in front. */
export function localized(limit: number): Reader {
  return (value) => {
    const parts = splitLocalized(value);
    if (parts === undefined) {
      return ERROR.typeMismatch;
    }
    const prefix = value.slice(0, value.length - parts.text.length);
    const body = cut(parts.text, limit);
    return { value: prefix + body.value, note: body.note };
  };
}

// A cut can fall inside a %XX escape, and what is left would not be an identifier.
const PARTIAL_ESCAPE = /%[0-9A-Fa-f]?$/;

/** An identifier, cut at a limit and never through an escape, so it is still an identifier. */
export function identifier(limit: number): Reader {
  return (value) => {
    if (!isIdentifier(value)) {
      return ERROR.typeMismatch;
    }
    const kept = cut(value, limit);
    if (kept.note === '') {
      return kept;
    }
    const head = kept.value.replace(PARTIAL_ESCAPE, '');
    // Nor through the brackets around a host, which must be whole.
    return { ...kept, value: isIdentifier(head) ? head : head.slice(0, head.lastIndexOf('[')) };
  };
}

export const longIdentifier: Reader = identifier(TEXT.longIdentifier);
export const shortIdentifier: Reader = identifier(TEXT.shortIdentifier);
