import { type Check, data } from './problems.js';

export type Json = Record<string, unknown>;

const FORMATTING = data('2.2');

export function isPlainObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function at(path: string, key: string): string {
  return path === '' ? key : `${path}.${key}`;
}

export function item(path: string, index: number): string {
  return `${path}[${index}]`;
}

/** What a value that is not null is, for a message; null is reported as a code of its own. */
function describe(value: unknown): string {
  return Array.isArray(value) ? 'an array' : `a ${typeof value}`;
}

/** Reports a null (never allowed outside extensions, Data 2.2) or any other wrong type. */
export function wrongType(check: Check, path: string, wanted: string, value: unknown): void {
  if (value === null) {
    check.report(path, 'null-value', FORMATTING, 'A null value is not allowed here.');
  } else {
    check.report(path, 'wrong-type', FORMATTING, `Expected ${wanted}, found ${describe(value)}.`);
  }
}

/** The value as an object, or undefined after reporting what it is instead. */
export function objectAt(check: Check, path: string, value: unknown): Json | undefined {
  if (isPlainObject(value)) {
    return value;
  }
  if (value === null || path !== '') {
    wrongType(check, path, 'an object', value);
  } else {
    check.report(
      path,
      'not-an-object',
      FORMATTING,
      `Expected an object, found ${describe(value)}.`,
    );
  }
  return undefined;
}

/**
 * Reports every key the specification does not allow at this place (Data 2.2), and says so when it
 * differs from an allowed one only in case.
 */
export function allowOnly(
  check: Check,
  path: string,
  value: Json,
  allowed: readonly string[],
  clause: string,
): void {
  for (const key of Object.keys(value)) {
    if (allowed.includes(key)) {
      continue;
    }
    const meant = allowed.find((name) => name.toLowerCase() === key.toLowerCase());
    if (meant === undefined) {
      check.report(at(path, key), 'unknown-property', clause, `"${key}" is not allowed here.`);
    } else {
      check.report(at(path, key), 'wrong-case', FORMATTING, `"${key}" must be written "${meant}".`);
    }
  }
}

export function present(value: Json, key: string): boolean {
  return Object.hasOwn(value, key) && value[key] !== undefined;
}

export function required(
  check: Check,
  path: string,
  value: Json,
  key: string,
  clause: string,
): boolean {
  if (present(value, key)) {
    return true;
  }
  check.report(at(path, key), 'missing-property', clause, `"${key}" is required.`);
  return false;
}

export interface FormatRule {
  clause: string;
  /** What the value must be, for the message: "an IRI". */
  name: string;
  test: (value: string) => boolean;
}

/** Checks a string with a format, the empty string included (Data 2.2). True when it passes. */
export function formatted(check: Check, path: string, value: unknown, rule: FormatRule): boolean {
  if (typeof value !== 'string') {
    wrongType(check, path, 'a string', value);
    return false;
  }
  if (!rule.test(value)) {
    check.report(path, 'invalid-format', rule.clause, `Expected ${rule.name}.`);
    return false;
  }
  return true;
}

/** Checks a value of one JSON type. Numeric strings are not numbers (Data 2.2). */
export function typed(
  check: Check,
  path: string,
  value: unknown,
  type: 'string' | 'boolean' | 'number',
): boolean {
  const ok =
    type === 'number' ? typeof value === 'number' && Number.isFinite(value) : typeof value === type;
  if (!ok) {
    wrongType(check, path, `a ${type}`, value);
  }
  return ok;
}

/** Checks a value that must be one of a few strings, matched exactly (Data 2.2). */
export function oneOf(
  check: Check,
  path: string,
  value: unknown,
  allowed: readonly string[],
  clause: string,
): boolean {
  if (!typed(check, path, value, 'string')) {
    return false;
  }
  if (!allowed.includes(value as string)) {
    check.report(path, 'invalid-value', clause, `Expected one of ${allowed.join(', ')}.`);
    return false;
  }
  return true;
}

/** The value as an array, or undefined after reporting it. */
export function arrayAt(check: Check, path: string, value: unknown): unknown[] | undefined {
  if (Array.isArray(value)) {
    return value;
  }
  wrongType(check, path, 'an array', value);
  return undefined;
}
