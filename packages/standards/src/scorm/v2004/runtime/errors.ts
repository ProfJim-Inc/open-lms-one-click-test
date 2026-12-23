/** The error codes of RTE 3.1.7. */
export const ERROR = {
  none: 0,
  general: 101,
  initializationFailure: 102,
  alreadyInitialized: 103,
  instanceTerminated: 104,
  terminationFailure: 111,
  terminateBeforeInitialize: 112,
  terminateAfterTerminate: 113,
  retrieveBeforeInitialize: 122,
  retrieveAfterTerminate: 123,
  storeBeforeInitialize: 132,
  storeAfterTerminate: 133,
  commitBeforeInitialize: 142,
  commitAfterTerminate: 143,
  argument: 201,
  getFailure: 301,
  setFailure: 351,
  commitFailure: 391,
  undefinedElement: 401,
  unimplementedElement: 402,
  notInitialized: 403,
  readOnly: 404,
  writeOnly: 405,
  typeMismatch: 406,
  outOfRange: 407,
  dependency: 408,
} as const;

export type ErrorCode = (typeof ERROR)[keyof typeof ERROR];

const ERROR_STRINGS: ReadonlyMap<string, string> = new Map([
  ['0', 'No Error'],
  ['101', 'General Exception'],
  ['102', 'General Initialization Failure'],
  ['103', 'Already Initialized'],
  ['104', 'Content Instance Terminated'],
  ['111', 'General Termination Failure'],
  ['112', 'Termination Before Initialization'],
  ['113', 'Termination After Termination'],
  ['122', 'Retrieve Data Before Initialization'],
  ['123', 'Retrieve Data After Termination'],
  ['132', 'Store Data Before Initialization'],
  ['133', 'Store Data After Termination'],
  ['142', 'Commit Before Initialization'],
  ['143', 'Commit After Termination'],
  ['201', 'General Argument Error'],
  ['301', 'General Get Failure'],
  ['351', 'General Set Failure'],
  ['391', 'General Commit Failure'],
  ['401', 'Undefined Data Model Element'],
  ['402', 'Unimplemented Data Model Element'],
  ['403', 'Data Model Element Value Not Initialized'],
  ['404', 'Data Model Element Is Read Only'],
  ['405', 'Data Model Element Is Write Only'],
  ['406', 'Data Model Element Type Mismatch'],
  ['407', 'Data Model Element Value Out Of Range'],
  ['408', 'Data Model Dependency Not Established'],
]);

/** The text for an error code, or an empty string for a code SCORM 2004 does not define. */
export function errorString(code: string): string {
  return ERROR_STRINGS.get(code) ?? '';
}

export type Refusal = { ok: false; code: ErrorCode; detail: string };
export type Outcome<T> = { ok: true; value: T } | Refusal;

export function done<T>(value: T): Outcome<T> {
  return { ok: true, value };
}

export function refused(code: ErrorCode, detail: string): Refusal {
  return { ok: false, code, detail };
}
