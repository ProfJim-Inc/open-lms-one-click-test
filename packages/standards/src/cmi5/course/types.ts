import { type ManifestProblemOf } from '../../scorm/shared/problems.js';
import { type XmlFailureCode } from '../../scorm/shared/xml.js';
import { type LaunchMethod, type MoveOn } from '../vocabulary.js';

/** One `<langstring>`: the text, and its `lang` attribute when there is one (cmi5 13.1). */
export interface Cmi5LangString {
  lang: string | null;
  text: string;
}

export interface Cmi5Objective {
  id: string;
  title: Cmi5LangString[];
  description: Cmi5LangString[];
}

/**
 * Where an AU's content is. `package`: a path inside the uploaded package. `external`: an absolute
 * http or https URL. `unsupported`: a URL with a scheme this LMS cannot launch (13.1.4 allows
 * application-specific schemes).
 */
export type Cmi5AuLocation =
  | { kind: 'package'; href: string }
  | { kind: 'external'; url: string }
  | { kind: 'unsupported'; url: string };

export interface Cmi5Au {
  kind: 'au';
  /** The publisher id: the `id` attribute, unaltered (9.6.2.3). */
  id: string;
  title: Cmi5LangString[];
  description: Cmi5LangString[];
  objectiveIds: string[];
  /** The `url` element as written, white space removed. */
  url: string;
  location: Cmi5AuLocation;
  /** False when the url's scheme cannot be launched by this LMS. */
  launchable: boolean;
  moveOn: MoveOn;
  /** 0 to 1, or null when the course structure gives none. */
  masteryScore: number | null;
  launchMethod: LaunchMethod;
  activityType: string | null;
  launchParameters: string | null;
  entitlementKey: string | null;
  /** The ids of the blocks this AU is in, outermost first. */
  blockIds: string[];
}

export interface Cmi5Block {
  kind: 'block';
  id: string;
  title: Cmi5LangString[];
  description: Cmi5LangString[];
  objectiveIds: string[];
  children: Cmi5Node[];
  /** The ids of the blocks this block is in, outermost first. */
  blockIds: string[];
}

export type Cmi5Node = Cmi5Au | Cmi5Block;

export interface Cmi5Course {
  /** The publisher id of the course. */
  id: string;
  title: Cmi5LangString[];
  description: Cmi5LangString[];
  objectives: Cmi5Objective[];
  /** AUs and blocks at the top level, in document order. */
  children: Cmi5Node[];
  /** Every AU at any depth, in document order. */
  aus: Cmi5Au[];
  /** Every block at any depth, in document order. */
  blocks: Cmi5Block[];
}

export type Cmi5CourseErrorCode =
  | XmlFailureCode
  | 'not-a-course-structure'
  | 'wrong-namespace'
  | 'missing-course'
  | 'missing-id'
  | 'invalid-id'
  | 'duplicate-id'
  | 'missing-title'
  | 'missing-description'
  | 'no-au'
  | 'empty-block'
  | 'missing-url'
  | 'unsafe-url'
  | 'relative-url-without-package'
  | 'launch-parameter-collision'
  | 'invalid-move-on'
  | 'invalid-launch-method'
  | 'invalid-mastery-score'
  | 'no-launchable-au';

export type Cmi5CourseWarningCode =
  | 'namespace-missing'
  | 'extension-ignored'
  | 'unknown-element'
  | 'unknown-attribute'
  | 'unknown-objective'
  | 'mastery-score-precision'
  | 'external-url'
  | 'unsupported-url-scheme'
  | 'course-id-reused'
  | 'too-many-problems';

export type Cmi5CourseProblem = ManifestProblemOf<Cmi5CourseErrorCode, Cmi5CourseWarningCode>;

export type Cmi5CourseResult =
  | { ok: true; course: Cmi5Course; warnings: Cmi5CourseProblem[] }
  | { ok: false; problems: Cmi5CourseProblem[] };

export interface ReadCmi5CourseOptions {
  /** Longest accepted course structure, in characters. Default 5,000,000. */
  maxLength?: number;
  /** Deepest accepted element nesting. Default 64. */
  maxDepth?: number;
  /**
   * False for a `cmi5.xml` uploaded on its own, where every AU url must be absolute (14.2).
   * Default true: the course structure came out of a ZIP package (14.1).
   */
  packaged?: boolean;
}
