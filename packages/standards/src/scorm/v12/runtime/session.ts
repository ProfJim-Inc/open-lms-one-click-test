import { finishWith, scorm12Entry } from '../outcome/finish.js';
import { type ElementContext } from './element.js';
import { ERROR, type ErrorCode, errorString } from './errors.js';
import { readElement, writeElement } from './model.js';
import { resolveSettings } from './settings.js';
import { copyState, openingState } from './state.js';
import { type Scorm12ApiOptions, type Scorm12AttemptState, type Scorm12Phase } from './types.js';

const TRUE = 'true';
const FALSE = 'false';

/** One launch of one SCO: the state machine of RTE 3.3.2.2 around the data model. */
export class Session {
  phase: Scorm12Phase = 'not-initialized';
  private lastError: ErrorCode = ERROR.none;
  private detail = '';
  private readonly context: ElementContext;
  private committed: Scorm12AttemptState;

  constructor(private readonly options: Scorm12ApiOptions) {
    const state = openingState(options.stored);
    this.context = {
      state,
      settings: resolveSettings(options.settings),
      entry: scorm12Entry(options.stored),
    };
    this.committed = copyState(state);
  }

  initialize(parameter: string): string {
    if (parameter !== '') {
      return this.fail(ERROR.invalidArgument, 'LMSInitialize takes an empty string');
    }
    if (this.phase !== 'not-initialized') {
      return this.fail(ERROR.general, 'LMSInitialize was already called for this launch');
    }
    this.phase = 'running';
    return this.pass();
  }

  finish(parameter: string): string {
    const refusal = this.refusal('LMSFinish', parameter);
    if (refusal !== undefined) {
      return refusal;
    }
    const finished = finishWith(this.context.state, this.context.settings);
    const failure = this.save(finished, true);
    if (failure !== undefined) {
      return failure;
    }
    this.context.state = finished;
    this.phase = 'finished';
    return this.pass();
  }

  commit(parameter: string): string {
    const refusal = this.refusal('LMSCommit', parameter);
    if (refusal !== undefined) {
      return refusal;
    }
    return this.save(this.context.state, false) ?? this.pass();
  }

  getValue(element: string): string {
    if (this.phase !== 'running') {
      this.fail(ERROR.notInitialized, this.notRunning('LMSGetValue'));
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
    if (this.phase !== 'running') {
      return this.fail(ERROR.notInitialized, this.notRunning('LMSSetValue'));
    }
    const result = writeElement(this.context, element, value);
    return result.ok ? this.pass() : this.fail(result.code, result.detail);
  }

  getLastError(): string {
    return String(this.lastError);
  }

  getDiagnostic(code: string): string {
    const last = String(this.lastError);
    if (this.lastError !== ERROR.none && (code === '' || code === last)) {
      return `${errorString(last)}: ${this.detail}`;
    }
    return errorString(code);
  }

  snapshot(): Scorm12AttemptState {
    return copyState(this.committed);
  }

  private refusal(name: string, parameter: string): string | undefined {
    if (parameter !== '') {
      return this.fail(ERROR.invalidArgument, `${name} takes an empty string`);
    }
    if (this.phase !== 'running') {
      return this.fail(ERROR.notInitialized, this.notRunning(name));
    }
    return undefined;
  }

  private notRunning(name: string): string {
    const when = this.phase === 'finished' ? 'after LMSFinish' : 'before LMSInitialize';
    return `${name} was called ${when}`;
  }

  /** Content must never see an exception, so a failing store becomes error 101. */
  private save(state: Scorm12AttemptState, finished: boolean): string | undefined {
    try {
      this.options.onCommit?.(copyState(state), { finished });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return this.fail(ERROR.general, `The data could not be stored: ${reason}`);
    }
    this.committed = copyState(state);
    return undefined;
  }

  private pass(): string {
    this.lastError = ERROR.none;
    this.detail = '';
    return TRUE;
  }

  private fail(code: ErrorCode, detail: string): string {
    this.lastError = code;
    this.detail = detail;
    return FALSE;
  }
}
