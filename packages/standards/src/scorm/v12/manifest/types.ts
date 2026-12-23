import {
  type PackageResource,
  type ReadManifestOptions,
  type ScormType,
} from '../../shared/package-types.js';
import {
  type ManifestProblemOf,
  type PackageErrorCode,
  type PackageWarningCode,
  type Problems,
} from '../../shared/problems.js';
import { type TimeLimitAction } from '../vocabulary.js';

export type { ReadManifestOptions, ScormType };

export interface Scorm12Prerequisites {
  /** The script exactly as written. It is not evaluated here. */
  script: string;
  /** The `type` attribute, normally `aicc_script`. */
  type: string | null;
}

export interface Scorm12Item {
  identifier: string;
  title: string;
  isVisible: boolean;
  /** The `identifierref`: the resource this item launches, if any. */
  resourceId: string | null;
  scormType: ScormType | null;
  /** Path inside the package, with the item's parameters applied. Null when nothing launches. */
  launchHref: string | null;
  parameters: string | null;
  masteryScore: number | null;
  maxTimeAllowed: string | null;
  timeLimitAction: TimeLimitAction | null;
  dataFromLms: string | null;
  prerequisites: Scorm12Prerequisites | null;
  children: Scorm12Item[];
}

export interface Scorm12Organization {
  identifier: string;
  title: string;
  items: Scorm12Item[];
}

export type Scorm12Resource = PackageResource;

export interface Scorm12Manifest {
  identifier: string;
  version: string | null;
  schema: string | null;
  schemaVersion: string | null;
  /** The organization to present: the declared default, or the first one when that is unusable. */
  defaultOrganizationId: string;
  organizations: Scorm12Organization[];
  resources: Scorm12Resource[];
}

export type ManifestErrorCode =
  PackageErrorCode | 'unsupported-schema' | 'unsupported-schema-version';

export type ManifestWarningCode =
  | PackageWarningCode
  | 'schema-version-missing'
  | 'element-in-other-namespace'
  | 'invalid-mastery-score'
  | 'invalid-max-time-allowed'
  | 'invalid-time-limit-action'
  | 'data-from-lms-too-long';

export type ManifestProblem = ManifestProblemOf<ManifestErrorCode, ManifestWarningCode>;

export type Scorm12Problems = Problems<ManifestErrorCode, ManifestWarningCode>;

export type ManifestResult =
  | { ok: true; manifest: Scorm12Manifest; warnings: ManifestProblem[] }
  | { ok: false; problems: ManifestProblem[] };
