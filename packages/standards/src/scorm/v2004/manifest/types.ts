import {
  type PackageItem,
  type PackageOrganization,
  type PackageResource,
} from '../../shared/package-types.js';
import {
  type ManifestProblemOf,
  type PackageErrorCode,
  type PackageWarningCode,
  type Problems,
} from '../../shared/problems.js';
import { type HideLmsUi, type TimeLimitAction } from '../vocabulary.js';

export type { ReadManifestOptions, ScormType } from '../../shared/package-types.js';

export type Scorm2004Edition = '2nd' | '3rd' | '4th';

/**
 * Sequencing and navigation a package can declare and this LMS does not enforce. Each one is
 * also the code of the warning that reports it.
 */
export const UNENFORCED_FEATURES = [
  'control-mode-not-enforced',
  'sequencing-rules-not-enforced',
  'limit-conditions-not-enforced',
  'rollup-rules-not-enforced',
  'objective-maps-not-enforced',
  'randomization-not-enforced',
  'delivery-controls-not-enforced',
  'constrained-choice-not-enforced',
  'rollup-considerations-not-enforced',
  'shared-data-not-supported',
] as const;
export type UnenforcedFeature = (typeof UNENFORCED_FEATURES)[number];

export type Scorm2004ErrorCode =
  PackageErrorCode | 'unsupported-schema' | 'unsupported-schema-version' | 'sequencing-too-large';

export type Scorm2004WarningCode =
  | PackageWarningCode
  | UnenforcedFeature
  | 'schema-version-missing'
  | 'invalid-time-limit-action'
  | 'data-from-lms-too-long'
  | 'invalid-completion-threshold'
  | 'completion-threshold-conflict'
  | 'invalid-min-normalized-measure'
  | 'invalid-satisfied-by-measure'
  | 'too-many-objectives'
  | 'invalid-duration-limit'
  | 'invalid-objective-id'
  | 'invalid-hide-lms-ui'
  | 'sequencing-reference-not-found'
  | 'element-in-other-namespace';

export type Scorm2004ManifestProblem = ManifestProblemOf<Scorm2004ErrorCode, Scorm2004WarningCode>;
export type Scorm2004Problems = Problems<Scorm2004ErrorCode, Scorm2004WarningCode>;

/** adlcp:completionThreshold. */
export interface Scorm2004CompletionThreshold {
  /** The value for cmi.completion_threshold. Null when the manifest defines none. */
  threshold: number | null;
  completedByMeasure: boolean;
  minProgressMeasure: number;
  /** Read for completeness. It only matters to rollup, which this LMS does not compute. */
  progressWeight: number;
}

/** imsss:primaryObjective. */
export interface Scorm2004PrimaryObjective {
  objectiveId: string | null;
  satisfiedByMeasure: boolean;
  minNormalizedMeasure: number;
  /** The value for cmi.scaled_passing_score. Null when satisfiedByMeasure is false. */
  scaledPassingScore: number | null;
}

export interface Scorm2004ItemSettings {
  /** adlcp:dataFromLMS, handed to the SCO as cmi.launch_data. */
  dataFromLms: string | null;
  timeLimitAction: TimeLimitAction | null;
  completionThreshold: Scorm2004CompletionThreshold | null;
  primaryObjective: Scorm2004PrimaryObjective | null;
  /** The objective ids the item declares, primary first. They start cmi.objectives. */
  objectiveIds: string[];
  /**
   * imsss:attemptAbsoluteDurationLimit as a timeinterval, handed to the SCO as
   * cmi.max_time_allowed. The LMS does not enforce it.
   */
  maxTimeAllowed: string | null;
  /** The LMS navigation controls the item asks to have hidden while it is shown. */
  hideLmsUi: HideLmsUi[];
}

export type Scorm2004Resource = PackageResource;
export type Scorm2004Item = PackageItem<Scorm2004ItemSettings>;
export type Scorm2004Organization = PackageOrganization<Scorm2004ItemSettings>;

export interface Scorm2004Manifest {
  identifier: string;
  version: string | null;
  schema: string | null;
  schemaVersion: string | null;
  /** The edition named by schemaversion. Null when the manifest has no schemaversion. */
  edition: Scorm2004Edition | null;
  /** The organization to present: the declared default, or the first one when that is unusable. */
  defaultOrganizationId: string;
  organizations: Scorm2004Organization[];
  resources: Scorm2004Resource[];
  /**
   * Every kind of sequencing the package declares that this LMS does not enforce, each once.
   * Complete even when the warning list was cut short.
   */
  unenforcedSequencing: UnenforcedFeature[];
}

export type Scorm2004ManifestResult =
  | { ok: true; manifest: Scorm2004Manifest; warnings: Scorm2004ManifestProblem[] }
  | { ok: false; problems: Scorm2004ManifestProblem[] };
