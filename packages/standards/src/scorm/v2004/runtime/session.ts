import { scorm2004Entry, scorm2004OpeningState } from '../outcome/attempt.js';
import { finishScorm2004Attempt } from '../outcome/finish.js';
import { type Context } from './element.js';
import { ERROR, type ErrorCode, errorString } from './errors.js';
import { readElement, writeElement } from './model.js';
import { navRequestToProcess } from './nav-request.js';
import { checkStoredState } from './restore.js';
import { resolveSettings } from './settings.js';
import { copyState } from './state.js';
import {
  type Scorm2004ApiOptions,
  type Scorm2004AttemptState,
  type Scorm2004Phase,
} from './types.js';

const TRUE = 'true';
const FALSE = 'false';
// RTE 3.1.5.3: a diagnostic is at most 255 characters.
const DIAGNOSTIC_LENGTH = 255;
const MILLISECONDS = 1000;

type Call = 'Initialize' | 'Terminate' | 'GetValue' | 'SetValue' | 'Commit';

/** The error for a call made outside a running session (RTE 3.1.6). */
const BEFORE: Readonly<Record<Exclude<Call, 'Initialize'>, ErrorCode>> = {
  Terminate: ERROR.terminateBeforeInitialize,
  GetValue: ERROR.retrieveBeforeInitialize,
  SetValue: ERROR.storeBeforeInitialize,
  Commit: ERROR.commitBeforeInitialize,
};
const AFTER: Readonly<Record<Call, ErrorCode>> = {
  Initialize: ERROR.instanceTerminated,
  Terminate: ERROR.terminateAfterTerminate,
  GetValue: ERROR.retrieveAfterTerminate,
  SetValue: ERROR.storeAfterTerminate,
  Commit: ERROR.commitAfterTerminate,
};

/** One launch of one SCO: the communication session of RTE 3.1.6 around the data model. */
export class Session {
  phase: Scorm2004Phase = 'not-initialized';
  private lastError: ErrorCode = ERROR.none;
  private detail = '';
  private readonly context: Context;
  private committed: Scorm2004AttemptState;
  // REQ_76.3: session time counts from the launch, which is when the host makes this object.
  private readonly startedAt: number | null;

  constructor(private readonly options: Scorm2004ApiOptions) {
    const settings = resolveSettings(options.settings);
    checkStoredState(options.stored);
    const state = scorm2004OpeningState(options.stored, settings.objectiveIds);
    this.context = { state, settings, entry: scorm2004Entry(options.stored) };
    this.committed = copyState(state);
    this.startedAt = this.clock();
  }

  initialize(parameter: string): string {
    if (parameter !== '') {
      return this.fail(ERROR.argument, 'Initialize takes an empty string');
    }
    if (this.phase !== 'not-initialized') {
      const code = this.phase === 'running' ? ERROR.alreadyInitialized : AFTER.Initialize;
      return this.fail(code, 'Initialize was already called for this launch');
    }
    this.phase = 'running';
    return this.pass();
  }

  terminate(parameter: string): string {
    if (!this.allowed('Terminate', parameter)) {
      return FALSE;
    }
    const finished = finishScorm2004Attempt(this.context.state, {
      measuredSessionSeconds: this.measuredSeconds(),
    });
    if (!this.save(finished)) {
      return FALSE;
    }
    this.context.state = finished;
    this.phase = 'terminated';
    return this.pass();
  }

  commit(parameter: string): string {
    if (!this.allowed('Commit', parameter)) {
      return FALSE;
    }
    return this.save(this.context.state) ? this.pass() : FALSE;
  }

  getValue(element: string): string {
    if (!this.isRunning('GetValue')) {
      return '';
    }
    const result = readElement(this.context, element);
    if (!result.ok) {
      this.fail(result.code, result.detail);
      return '';
    }
    this.pass();
    return result.value;
  }

  setValue(element: string, value: string): string {
    if (!this.isRunning('SetValue')) {
      return FALSE;
    }
    const result = writeElement(this.context, element, value);
    return result.ok ? this.pass(result.value) : this.fail(result.code, result.detail);
  }

  getLastError(): string {
    return String(this.lastError);
  }

  getDiagnostic(code: string): string {
    const last = String(this.lastError);
    if (code !== '' && code !== last) {
      return errorString(code);
    }
    const explained =
      this.lastError === ERROR.none ? this.detail : `${errorString(last)}: ${this.detail}`;
    return (this.detail === '' ? errorString(last) : explained).slice(0, DIAGNOSTIC_LENGTH);
  }

  snapshot(): Scorm2004AttemptState {
    return copyState(this.committed);
  }

  /** The host's clock, or null when there is none or it fails. Content never sees it throw. */
  private clock(): number | null {
    try {
      const now = (this.options.now ?? Date.now)();
      return typeof now === 'number' && Number.isFinite(now) ? now : null;
    } catch {
      return null;
    }
  }

  private measuredSeconds(): number | null {
    const now = this.clock();
    if (now === null || this.startedAt === null) {
      return null;
    }
    return (now - this.startedAt) / MILLISECONDS;
  }

  private allowed(call: 'Terminate' | 'Commit', parameter: string): boolean {
    if (parameter !== '') {
      this.fail(ERROR.argument, `${call} takes an empty string`);
      return false;
    }
    return this.isRunning(call);
  }

  private isRunning(call: Exclude<Call, 'Initialize'>): boolean {
    if (this.phase === 'running') {
      return true;
    }
    const after = this.phase === 'terminated';
    this.fail(
      after ? AFTER[call] : BEFORE[call],
      `${call} was called ${after ? 'after Terminate' : 'before Initialize'}`,
    );
    return false;
  }

  /**
   * Content must never see an exception, so a failing store becomes error 391, for Commit
   * (REQ_8.3) and for Terminate (REQ_5.2.1.1) alike.
   */
  private save(state: Scorm2004AttemptState): boolean {
    const navRequest = navRequestToProcess(state);
    try {
      this.options.onCommit?.(copyState(state), { terminated: state.terminated, navRequest });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.fail(ERROR.commitFailure, `The data could not be stored: ${reason}`);
      return false;
    }
    this.committed = copyState(state);
    return true;
  }

  private pass(note = ''): string {
    this.lastError = ERROR.none;
    this.detail = note;
    return TRUE;
  }

  private fail(code: ErrorCode, detail: string): string {
    this.lastError = code;
    this.detail = detail;
    return FALSE;
  }
}
