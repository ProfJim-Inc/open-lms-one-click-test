import { errorString } from './errors.js';
import { Session } from './session.js';
import { type Scorm2004Api, type Scorm2004ApiOptions } from './types.js';

/**
 * The SCORM 2004 API (`API_1484_11`) for one launch of one SCO. Content is not type checked,
 * so every argument is turned into a string first. The functions do not use `this` and can be
 * passed around.
 *
 * Throws a RangeError when the launch settings cannot be served to content, or when `stored`
 * is not a state this library stored.
 */
export function createScorm2004Api(options: Scorm2004ApiOptions): Scorm2004Api {
  const session = new Session(options);
  return {
    Initialize: (parameter) => session.initialize(String(parameter)),
    Terminate: (parameter) => session.terminate(String(parameter)),
    GetValue: (element) => session.getValue(String(element)),
    SetValue: (element, value) => session.setValue(String(element), String(value)),
    Commit: (parameter) => session.commit(String(parameter)),
    GetLastError: () => session.getLastError(),
    GetErrorString: (errorCode) => errorString(String(errorCode)),
    GetDiagnostic: (errorCode) => session.getDiagnostic(String(errorCode)),
    phase: () => session.phase,
    snapshot: () => session.snapshot(),
  };
}
