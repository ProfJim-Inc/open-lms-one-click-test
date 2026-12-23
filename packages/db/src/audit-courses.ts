import { type Deleted, deleted } from './audit-names.js';
import { id, oneOf } from './audit-roles.js';
import { type ModuleCounts } from './courses/modules/plan.js';
import { SCORM_VERSIONS } from './schema.js';
import { ENROLMENT_RULE_KINDS } from './schema/enrolment-rules.js';

/** `itemId` is there when the package went to an item of a course made of modules. */
export type Cmi5Package = { version: string; itemId?: string };
export type ScormPackage = Cmi5Package & { scormVersion: string };
export type RuleOnCourse = { ruleId: string; kind: (typeof ENROLMENT_RULE_KINDS)[number] };

function versionNumber(value: unknown): string {
  if (typeof value !== 'string' || !/^[1-9]\d{0,8}$/.test(value)) {
    throw new Error('audit: a version is recorded by its number only');
  }
  return value;
}

export const cmi5Package = (given: Cmi5Package): Cmi5Package => ({
  version: versionNumber(given.version),
  ...(given.itemId === undefined ? {} : { itemId: id(given.itemId) }),
});

export const scormPackage = (given: ScormPackage): ScormPackage => ({
  ...cmi5Package(given),
  scormVersion: oneOf(SCORM_VERSIONS, given.scormVersion, 'a SCORM version'),
});

export const ruleOnCourse = (given: RuleOnCourse): RuleOnCourse => ({
  ruleId: id(given.ruleId),
  kind: oneOf(ENROLMENT_RULE_KINDS, given.kind, 'a rule kind'),
});

const MODULE_COUNTS = [
  'modulesAdded',
  'modulesChanged',
  'modulesRemoved',
  'itemsAdded',
  'itemsChanged',
  'itemsRemoved',
] as const satisfies (keyof ModuleCounts)[];

export type ModulesChanged = Record<(typeof MODULE_COUNTS)[number], string>;

function count(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{1,4}$/.test(value)) {
    throw new Error('audit: a change of modules is recorded by its counts only');
  }
  return value;
}

export const modulesChanged = (given: ModulesChanged): ModulesChanged =>
  Object.fromEntries(MODULE_COUNTS.map((name) => [name, count(given[name])])) as ModulesChanged;

export const countsToRecord = (counts: ModuleCounts): ModulesChanged =>
  Object.fromEntries(MODULE_COUNTS.map((name) => [name, String(counts[name])])) as ModulesChanged;

/** `content` is all that a course without modules plays: its kind, address and completion rule. */
export const COURSE_FIELDS = [
  'title',
  'description',
  'category',
  'thumbnailUrl',
  'content',
] as const;
export type CourseField = (typeof COURSE_FIELDS)[number];
type CourseChange = { changed: CourseField[] };

const KEEPERS = ['rule', 'path'] as const;
export type EnrolmentGiven = { courseId: string };
/** `keptBy` is there when a rule or a learning path still covers the person, who stays enrolled. */
export type EnrolmentTaken = { courseId: string; keptBy?: (typeof KEEPERS)[number] };

const enrolmentGiven = ({ courseId }: EnrolmentGiven): EnrolmentGiven => ({
  courseId: id(courseId),
});

const enrolmentTaken = ({ courseId, keptBy }: EnrolmentTaken): EnrolmentTaken => ({
  courseId: id(courseId),
  ...(keptBy === undefined ? {} : { keptBy: oneOf(KEEPERS, keptBy, 'what keeps them') }),
});

const none = (): Record<string, never> => ({});
const courseChange = ({ changed }: CourseChange): CourseChange => ({
  changed: changed.map((field) => oneOf(COURSE_FIELDS, field, 'a changed field')),
});

export interface CourseAudit {
  'course.created': Record<string, never>;
  'course.updated': CourseChange;
  'course.published': Record<string, never>;
  'course.unpublished': Record<string, never>;
  'course.deleted': Deleted;
  'course.scorm_package_added': ScormPackage;
  'course.cmi5_package_added': Cmi5Package;
  'course.modules_changed': ModulesChanged;
  'enrolment.added': EnrolmentGiven;
  'enrolment.removed': EnrolmentTaken;
  'enrolment_rule.created': RuleOnCourse;
  'enrolment_rule.deleted': RuleOnCourse;
}

export const COURSE_DETAILS = {
  'course.created': none,
  'course.updated': courseChange,
  'course.published': none,
  'course.unpublished': none,
  'course.deleted': deleted,
  'course.scorm_package_added': scormPackage,
  'course.cmi5_package_added': cmi5Package,
  'course.modules_changed': modulesChanged,
  'enrolment.added': enrolmentGiven,
  'enrolment.removed': enrolmentTaken,
  'enrolment_rule.created': ruleOnCourse,
  'enrolment_rule.deleted': ruleOnCourse,
};

export const COURSE_TARGETS = {
  'course.created': 'course',
  'course.updated': 'course',
  'course.published': 'course',
  'course.unpublished': 'course',
  'course.deleted': 'course',
  'course.scorm_package_added': 'course',
  'course.cmi5_package_added': 'course',
  'course.modules_changed': 'course',
  'enrolment.added': 'person',
  'enrolment.removed': 'person',
  'enrolment_rule.created': 'course',
  'enrolment_rule.deleted': 'course',
} as const satisfies Record<keyof CourseAudit, string>;
