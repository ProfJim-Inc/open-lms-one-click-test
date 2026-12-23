import {
  type CompletionStatus,
  type Credit,
  type Exit,
  type Mode,
  type SuccessStatus,
  type TimeLimitAction,
} from '../vocabulary.js';

/** A value is null until it is set: the standard tells "never set" (403) from an empty string. */
export interface Scorm2004Score {
  scaled: string | null;
  raw: string | null;
  min: string | null;
  max: string | null;
}

export interface Scorm2004Comment {
  comment: string | null;
  location: string | null;
  timestamp: string | null;
}

export interface Scorm2004Objective {
  id: string;
  score: Scorm2004Score;
  successStatus: SuccessStatus;
  completionStatus: CompletionStatus;
  progressMeasure: string | null;
  description: string | null;
}

export interface Scorm2004Interaction {
  id: string;
  type: string | null;
  /** Objective identifiers, from `cmi.interactions.n.objectives.n.id`. */
  objectives: string[];
  timestamp: string | null;
  /** Patterns, from `cmi.interactions.n.correct_responses.n.pattern`. */
  correctResponses: string[];
  weighting: string | null;
  learnerResponse: string | null;
  result: string | null;
  latency: string | null;
  description: string | null;
}

export interface Scorm2004Preference {
  audioLevel: string;
  language: string;
  deliverySpeed: string;
  audioCaptioning: string;
}

/**
 * Everything one attempt on one SCO has to remember between launches. Plain JSON: values are
 * kept as the strings the content sent, because content reads them back as strings. A state has
 * at most `SCORM2004_MAX_STATE_LENGTH` characters: SetValue refuses more with error 351.
 */
export interface Scorm2004AttemptState {
  /** As the SCO set it. What GetValue reports can differ: see `scorm2004CompletionStatus`. */
  completionStatus: CompletionStatus;
  /** As the SCO set it. What GetValue reports can differ: see `scorm2004SuccessStatus`. */
  successStatus: SuccessStatus;
  score: Scorm2004Score;
  progressMeasure: string | null;
  location: string | null;
  suspendData: string | null;
  /** Accumulated time, as a timeinterval such as PT1H5M. */
  totalTime: string;
  /** The last `cmi.session_time` sent and not yet added to `totalTime`. Null when none. */
  sessionTime: string | null;
  /** The last `cmi.exit` sent. Empty when the content did not set it. */
  exit: Exit;
  /** True once Terminate was called in the session that produced this state. */
  terminated: boolean;
  commentsFromLearner: Scorm2004Comment[];
  objectives: Scorm2004Objective[];
  interactions: Scorm2004Interaction[];
  preference: Scorm2004Preference;
  /** The last `adl.nav.request` sent in this session. `_none_` when there is none. */
  navRequest: string;
}

/** What the LMS can tell a SCO about `adl.nav.request_valid`. Anything left out is "unknown". */
export interface Scorm2004Navigation {
  continue?: boolean;
  previous?: boolean;
  /** The item identifiers the learner may go to. Decides `choice` and `jump` targets. */
  targets?: readonly string[];
}

export interface Scorm2004LaunchSettings {
  /** `cmi.learner_id`. */
  learnerId: string;
  /** `cmi.learner_name`. */
  learnerName: string;
  /**
   * `cmi.mode`. Default `normal`. The mode is told to the SCO and makes browse and review
   * no-credit, and nothing else: a `browse` or `review` launch reads and stores data like any other, and
   * a launch after an ended attempt starts from new data in every mode. A host that shows a
   * finished attempt for review decides for itself whether to keep what that launch stores.
   */
  mode?: Mode;
  /** `cmi.credit` in normal mode, default `credit`. Browse and review are always `no-credit`. */
  credit?: Credit;
  /** `cmi.completion_threshold`, 0 to 1, from `adlcp:completionThreshold`. */
  completionThreshold?: number | null;
  /** `cmi.scaled_passing_score`, -1 to 1, from the primary objective of the item. */
  scaledPassingScore?: number | null;
  /** `cmi.max_time_allowed`, as a timeinterval. Told to the SCO, not enforced. */
  maxTimeAllowed?: string | null;
  /** `cmi.time_limit_action`. Told to the SCO, not enforced. */
  timeLimitAction?: TimeLimitAction | null;
  /** `cmi.launch_data`, from `adlcp:dataFromLMS`. */
  launchData?: string | null;
  /** `cmi.comments_from_lms`. */
  commentsFromLms?: readonly Partial<Scorm2004Comment>[];
  /** The objective ids the item declares. A new attempt starts with one objective for each. */
  objectiveIds?: readonly string[];
  navigation?: Scorm2004Navigation;
  /**
   * Characters of `cmi.suspend_data` to keep. Default and minimum 64000. The whole state is held
   * to `SCORM2004_MAX_STATE_LENGTH` all the same.
   */
  maxSuspendDataLength?: number;
}

export type Scorm2004Phase = 'not-initialized' | 'running' | 'terminated';

/** A navigation request. This library hands it over and does not act on it. */
export interface Scorm2004NavRequest {
  request:
    | 'continue'
    | 'previous'
    | 'choice'
    | 'jump'
    | 'exit'
    | 'exitAll'
    | 'abandon'
    | 'abandonAll'
    | 'suspendAll'
    | '_none_';
  /** The item identifier, for `choice` and `jump`. */
  target: string | null;
}

export interface Scorm2004CommitInfo {
  /** True for the commit made by `Terminate`. */
  terminated: boolean;
  /**
   * The request the LMS is to process when the SCO is taken away. It is what the SCO set in
   * `adl.nav.request`, with the rules for `cmi.exit` applied: none after `suspend` unless the
   * SCO asked for `suspendAll` (REQ_47.5), and `exitAll` after `time-out` or `logout`
   * (REQ_63.4). The state keeps the value the SCO set.
   */
  navRequest: Scorm2004NavRequest;
}

export interface Scorm2004ApiOptions {
  settings: Scorm2004LaunchSettings;
  /**
   * The state saved by the previous launch of this attempt. Omit for a first launch. It is
   * checked at launch, and a value that is not a state this library stored is refused with a
   * RangeError.
   */
  stored?: Scorm2004AttemptState | null;
  /** Called with a fresh copy of the state on every successful `Commit` and `Terminate`. */
  onCommit?: (state: Scorm2004AttemptState, info: Scorm2004CommitInfo) => void;
  /**
   * The current time in milliseconds, default `Date.now`. A session that never sets
   * `cmi.session_time` is timed with it from launch to Terminate (REQ_76.3), so make the API
   * object when the SCO is launched.
   */
  now?: () => number;
}

export interface Scorm2004Api {
  Initialize(parameter: string): string;
  Terminate(parameter: string): string;
  GetValue(element: string): string;
  SetValue(element: string, value: string): string;
  Commit(parameter: string): string;
  GetLastError(): string;
  GetErrorString(errorCode: string): string;
  GetDiagnostic(errorCode: string): string;
  phase(): Scorm2004Phase;
  /** A copy of the state as of the last commit, or as launched when nothing was committed yet. */
  snapshot(): Scorm2004AttemptState;
}
