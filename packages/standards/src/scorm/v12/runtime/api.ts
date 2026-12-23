import { errorString } from './errors.js';
import { Session } from './session.js';
import { type Scorm12Api, type Scorm12ApiOptions } from './types.js';

/**
 * The SCORM 1.2 API for one launch of one SCO. Content is not type checked, so every argument
 * is turned into a string first. The functions do not use `this` and can be passed around.
 *
 * Throws a RangeError when the launch settings cannot be served to content.
 */
export function createScorm12Api(options: Scorm12ApiOptions): Scorm12Api {
  const session = new Session(options);
  return {
    LMSInitialize: (parameter) => session.initialize(String(parameter)),
    LMSFinish: (parameter) => session.finish(String(parameter)),
    LMSGetValue: (element) => session.getValue(String(element)),
    LMSSetValue: (element, value) => session.setValue(String(element), String(value)),
    LMSCommit: (parameter) => session.commit(String(parameter)),
    LMSGetLastError: () => session.getLastError(),
    LMSGetErrorString: (errorCode) => errorString(String(errorCode)),
    LMSGetDiagnostic: (errorCode) => session.getDiagnostic(String(errorCode)),
    phase: () => session.phase,
    snapshot: () => session.snapshot(),
  };
}
