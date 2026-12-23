export { DEFAULT_MAX_LENGTH as DEFAULT_MAX_MANIFEST_LENGTH } from './shared/package.js';
export { launchableItems, readScorm12Manifest } from './v12/manifest/read.js';
export type {
  ManifestErrorCode,
  ManifestProblem,
  ManifestResult,
  ManifestWarningCode,
  ReadManifestOptions,
  Scorm12Item,
  Scorm12Manifest,
  Scorm12Organization,
  Scorm12Prerequisites,
  Scorm12Resource,
  ScormType,
} from './v12/manifest/types.js';

export { createScorm12Api } from './v12/runtime/api.js';
export type {
  Scorm12Api,
  Scorm12ApiOptions,
  Scorm12AttemptState,
  Scorm12CommitInfo,
  Scorm12Interaction,
  Scorm12LaunchSettings,
  Scorm12Objective,
  Scorm12Phase,
  Scorm12Preference,
  Scorm12Score,
} from './v12/runtime/types.js';

export { finishScorm12Attempt, scorm12Entry } from './v12/outcome/finish.js';
export { summariseScorm12Attempt } from './v12/outcome/summary.js';
export type { Scorm12Outcome, Scorm12Success } from './v12/outcome/summary.js';

export { addTimespans, formatTimespan, parseTimespan, timespanToSeconds } from './v12/timespan.js';
export type {
  Credit,
  EntryValue,
  ExitValue,
  LessonMode,
  LessonStatus,
  TimeLimitAction,
} from './v12/vocabulary.js';

export { readScorm2004Manifest } from './v2004/manifest/read.js';
export { UNENFORCED_FEATURES } from './v2004/manifest/types.js';
export type {
  Scorm2004CompletionThreshold,
  Scorm2004Edition,
  Scorm2004ErrorCode,
  Scorm2004Item,
  Scorm2004ItemSettings,
  Scorm2004Manifest,
  Scorm2004ManifestProblem,
  Scorm2004ManifestResult,
  Scorm2004Organization,
  Scorm2004PrimaryObjective,
  Scorm2004Resource,
  Scorm2004WarningCode,
  UnenforcedFeature,
} from './v2004/manifest/types.js';
export { scorm2004ItemLaunchSettings } from './v2004/launch.js';
export type { Scorm2004ItemLaunch } from './v2004/launch.js';

export { createScorm2004Api } from './v2004/runtime/api.js';
export { MAX_STATE_LENGTH as SCORM2004_MAX_STATE_LENGTH } from './v2004/runtime/state-limit.js';
export { isScorm2004AttemptState } from './v2004/runtime/restore.js';
export type {
  Scorm2004Api,
  Scorm2004ApiOptions,
  Scorm2004AttemptState,
  Scorm2004Comment,
  Scorm2004CommitInfo,
  Scorm2004Interaction,
  Scorm2004LaunchSettings,
  Scorm2004Navigation,
  Scorm2004NavRequest,
  Scorm2004Objective,
  Scorm2004Phase,
  Scorm2004Preference,
  Scorm2004Score,
} from './v2004/runtime/types.js';

export {
  scorm2004AttemptEnded,
  scorm2004Entry,
  scorm2004OpeningState,
  scorm2004Suspended,
} from './v2004/outcome/attempt.js';
export { finishScorm2004Attempt } from './v2004/outcome/finish.js';
export type { FinishOptions as Scorm2004FinishOptions } from './v2004/outcome/finish.js';
export { scorm2004CompletionStatus, scorm2004SuccessStatus } from './v2004/outcome/status.js';
export type {
  StatusInput as Scorm2004StatusInput,
  StatusRules as Scorm2004StatusRules,
} from './v2004/outcome/status.js';
export { summariseScorm2004Attempt } from './v2004/outcome/summary.js';
export type { Scorm2004Outcome } from './v2004/outcome/summary.js';
export type { ScormOutcome, ScormSuccess } from './shared/outcome.js';

export {
  addDurations,
  durationToSeconds,
  formatDuration,
  parseDuration,
} from './v2004/duration.js';
export type {
  CompletionStatus,
  Credit as Scorm2004Credit,
  Entry as Scorm2004EntryValue,
  Exit as Scorm2004ExitValue,
  HideLmsUi,
  InteractionType as Scorm2004InteractionType,
  Mode as Scorm2004Mode,
  SuccessStatus,
  TimeLimitAction as Scorm2004TimeLimitAction,
} from './v2004/vocabulary.js';
