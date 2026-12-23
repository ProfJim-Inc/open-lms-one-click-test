export const ERROR = {
  none: 0,
  general: 101,
  invalidArgument: 201,
  noChildren: 202,
  notAnArray: 203,
  notInitialized: 301,
  notImplemented: 401,
  keyword: 402,
  readOnly: 403,
  writeOnly: 404,
  incorrectType: 405,
} as const;

export type ErrorCode = (typeof ERROR)[keyof typeof ERROR];

const ERROR_STRINGS: ReadonlyMap<string, string> = new Map([
  ['0', 'No error'],
  ['101', 'General exception'],
  ['201', 'Invalid argument error'],
  ['202', 'Element cannot have children'],
  ['203', 'Element not an array - cannot have count'],
  ['301', 'Not initialized'],
  ['401', 'Not implemented error'],
  ['402', 'Invalid set value, element is a keyword'],
  ['403', 'Element is read only'],
  ['404', 'Element is write only'],
  ['405', 'Incorrect Data Type'],
]);

/** The text for an error code, or an empty string for a code SCORM 1.2 does not define. */
export function errorString(code: string): string {
  return ERROR_STRINGS.get(code) ?? '';
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; code: ErrorCode; detail: string };

export function done<T>(value: T): Outcome<T> {
  return { ok: true, value };
}

export function refused(code: ErrorCode, detail: string): Outcome<never> {
  return { ok: false, code, detail };
}
