import {
  type Credit,
  type ExitValue,
  type LessonMode,
  type LessonStatus,
  type TimeLimitAction,
} from '../vocabulary.js';

export interface Scorm12Score {
  raw: string;
  min: string;
  max: string;
}

export interface Scorm12Objective {
  id: string;
  score: Scorm12Score;
  status: string;
}

export interface Scorm12Interaction {
  id: string;
  /** Objective identifiers, from `cmi.interactions.n.objectives.n.id`. */
  objectives: string[];
  time: string;
  type: string;
  /** Patterns, from `cmi.interactions.n.correct_responses.n.pattern`. */
  correctResponses: string[];
  weighting: string;
  studentResponse: string;
  result: string;
  latency: string;
}

export interface Scorm12Preference {
  audio: string;
  language: string;
  speed: string;
  text: string;
}

/**
 * Everything one attempt on one SCO has to remember between launches. Plain JSON: values are
 * kept as the strings the content sent, because content reads them back as strings. An attempt
 * has at most 400 objectives and 1000 interactions, and an interaction at most 40 objective ids
 * and 40 correct responses: LMSSetValue refuses more with error 101.
 */
export interface Scorm12AttemptState {
  lessonLocation: string;
  lessonStatus: LessonStatus;
  score: Scorm12Score;
  /** Accumulated time, as HHHH:MM:SS.SS. */
  totalTime: string;
  /** The last `cmi.core.session_time` sent and not yet added to `totalTime`. Empty when none. */
  sessionTime: string;
  /** The last `cmi.core.exit` sent. Empty when the content did not set it. */
  exit: ExitValue;
  suspendData: string;
  comments: string;
  objectives: Scorm12Objective[];
  interactions: Scorm12Interaction[];
  preference: Scorm12Preference;
}

export interface Scorm12LaunchSettings {
  /** `cmi.core.student_id`. */
  learnerId: string;
  /** `cmi.core.student_name`. */
  learnerName: string;
  /** `cmi.core.credit` in normal mode, default `credit`. Browse and review are always `no-credit`. */
  credit?: Credit;
  /** `cmi.core.lesson_mode`. Default `normal`. */
  mode?: LessonMode;
  /** From `adlcp:masteryscore`, 0 to 100. */
  masteryScore?: number | null;
  /** From `adlcp:maxtimeallowed`, as HHHH:MM:SS.SS. */
  maxTimeAllowed?: string | null;
  /** From `adlcp:timelimitaction`. */
  timeLimitAction?: TimeLimitAction | null;
  /** From `adlcp:datafromlms`, served as `cmi.launch_data`. */
  launchData?: string | null;
  commentsFromLms?: string | null;
}

export type Scorm12Phase = 'not-initialized' | 'running' | 'finished';

export interface Scorm12CommitInfo {
  /** True for the commit made by `LMSFinish`. */
  finished: boolean;
}

export interface Scorm12ApiOptions {
  settings: Scorm12LaunchSettings;
  /** The state saved by the previous launch of this attempt. Omit for a first launch. */
  stored?: Scorm12AttemptState | null;
  /** Called with a fresh copy of the state on every successful `LMSCommit` and `LMSFinish`. */
  onCommit?: (state: Scorm12AttemptState, info: Scorm12CommitInfo) => void;
}

export interface Scorm12Api {
  LMSInitialize(parameter: string): string;
  LMSFinish(parameter: string): string;
  LMSGetValue(element: string): string;
  LMSSetValue(element: string, value: string): string;
  LMSCommit(parameter: string): string;
  LMSGetLastError(): string;
  LMSGetErrorString(errorCode: string): string;
  LMSGetDiagnostic(errorCode: string): string;
  phase(): Scorm12Phase;
  /** A copy of the state as of the last commit, or as launched when nothing was committed yet. */
  snapshot(): Scorm12AttemptState;
}
