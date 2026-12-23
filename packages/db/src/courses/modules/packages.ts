import { and, eq, isNull } from 'drizzle-orm';
import { type AuditActor, type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { changeCourse, type CourseChangeResult, type CourseRow } from '../authoring.js';
import { settleCourse } from '../items/total.js';
import { holdForItems } from './publish.js';
import { nextRevision } from './revision.js';
import { itemColumns } from './values.js';

const { attempts, courseItems, courseModules, MAX_COURSE_ITEMS, MAX_MODULE_ITEMS } = schema;

/** Where an upload goes in a course made of modules: a new item at the end, or an item's place. */
export type PackageTarget = { moduleId: string } | { itemId: string };

export interface PackagePlace {
  organisationId: string;
  courseId: string;
  kind: 'scorm' | 'cmi5';
  /** What the package calls itself: a new item is called that. */
  title: string;
  /** Left out for a course that keeps its own content. */
  target?: PackageTarget;
  /** Who the record names when an uploaded video makes way for the package. */
  actor?: AuditActor;
}

/**
 * `no_place`: the module or the item is not in this course. `not_divided`: the course has no
 * modules yet, so it has to be saved with them first. `module_full` and `course_full`: no more
 * items fit in it.
 */
export type PlaceRefusal =
  | Exclude<CourseChangeResult['status'], 'updated'>
  | 'no_place'
  | 'not_divided'
  | 'module_full'
  | 'course_full';

/** `itemId` is null for the content of a course without modules. */
export type PlacedPackage =
  { status: 'placed'; course: CourseRow; itemId: string | null } | { status: PlaceRefusal };

const uploaded = (kind: PackagePlace['kind']) =>
  itemColumns({ kind, contentUrl: null, completionRule: 'content_reports' });

const MAX_TITLE = 200;
const NOT_ONE_LINE = /[\p{Cc}\u2028\u2029]+/gu;
const HALF_A_CHARACTER = /[\uD800-\uDBFF]$/;

/** A title from a package, as an item's title may be: one line, not empty and not too long. */
export function itemTitle(title: string, kind: PackagePlace['kind']): string {
  const line = title.replace(NOT_ONE_LINE, ' ').trim().slice(0, MAX_TITLE);
  return (
    line.replace(HALF_A_CHARACTER, '').trim() ||
    (kind === 'scorm' ? 'SCORM package' : 'cmi5 package')
  );
}

const itemsWhere = (courseId: string) =>
  and(eq(courseItems.courseId, courseId), isNull(courseItems.removedAt));

async function addItem(
  tx: Transaction,
  { organisationId, courseId, kind, title }: PackagePlace,
  moduleId: string,
): Promise<string> {
  const [module] = await tx
    .select({ id: courseModules.id })
    .from(courseModules)
    .where(and(eq(courseModules.id, moduleId), eq(courseModules.courseId, courseId)));
  if (!module) {
    return 'no_place';
  }
  const inModule = and(itemsWhere(courseId), eq(courseItems.moduleId, moduleId));
  const position = await tx.$count(courseItems, inModule);
  if (position >= MAX_MODULE_ITEMS) {
    return 'module_full';
  }
  if ((await tx.$count(courseItems, itemsWhere(courseId))) >= MAX_COURSE_ITEMS) {
    return 'course_full';
  }
  const place = { organisationId, courseId, moduleId, position };
  const [item] = await tx
    .insert(courseItems)
    .values({ ...place, ...uploaded(kind), title: itemTitle(title, kind) })
    .returning({ id: courseItems.id });
  return item.id;
}

async function changeItem(
  tx: Transaction,
  { courseId, kind }: PackagePlace,
  itemId: string,
): Promise<string> {
  const mine = and(itemsWhere(courseId), eq(courseItems.id, itemId));
  const [item] = await tx.select({ kind: courseItems.kind }).from(courseItems).where(mine);
  if (!item) {
    return 'no_place';
  }
  if (item.kind !== kind && (await tx.$count(attempts, eq(attempts.itemId, itemId))) > 0) {
    return 'kind_in_use';
  }
  await tx
    .update(courseItems)
    .set({ ...uploaded(kind), libraryItemId: null })
    .where(mine);
  return itemId;
}

const REFUSALS = ['no_place', 'module_full', 'course_full', 'kind_in_use'] as const;
const isRefusal = (result: string): result is (typeof REFUSALS)[number] =>
  (REFUSALS as readonly string[]).includes(result);

async function placeInModules(
  tx: Transaction,
  place: PackagePlace,
  target: PackageTarget,
  published: boolean,
): Promise<PlacedPackage> {
  const result = await ('moduleId' in target
    ? addItem(tx, place, target.moduleId)
    : changeItem(tx, place, target.itemId));
  if (isRefusal(result)) {
    return { status: result };
  }
  if (published) {
    await settleCourse(tx, place.courseId);
  }
  return { status: 'placed', course: await nextRevision(tx, place.courseId), itemId: result };
}

/** The content of a course without modules, which is also the item under the course's own id. */
async function placeInCourse(tx: Transaction, place: PackagePlace): Promise<PlacedPackage> {
  const { organisationId, courseId, kind, actor } = place;
  const content = { kind, contentUrl: null, completionRule: 'content_reports' } as const;
  const changed = await changeCourse(tx, organisationId, courseId, { content }, actor);
  return changed.status === 'updated'
    ? { status: 'placed', course: changed.course, itemId: null }
    : changed;
}

/**
 * Makes room for a package. Locks the course to the end, so two uploads at once get two versions
 * or two items, and nobody starts an item while its kind changes.
 */
export async function placePackage(tx: Transaction, place: PackagePlace): Promise<PlacedPackage> {
  const { organisationId, courseId, target } = place;
  if (!target) {
    return placeInCourse(tx, place);
  }
  const course = await holdForItems(tx, organisationId, courseId);
  if (!course) {
    return { status: 'not_found' };
  }
  if (course.hasModules) {
    return placeInModules(tx, place, target, course.published);
  }
  if ('moduleId' in target) {
    return { status: 'not_divided' };
  }
  return target.itemId === courseId ? placeInCourse(tx, place) : { status: 'no_place' };
}
