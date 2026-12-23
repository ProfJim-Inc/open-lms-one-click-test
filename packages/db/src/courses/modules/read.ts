import { and, asc, eq, exists, inArray, isNull } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import { type CourseKindName, type CourseRow } from '../authoring.js';
import { isCourseStarted } from '../started.js';
import { canBeFirstItem, type StoredItem } from './values.js';

const { attempts, courseItems, courseModules, courses } = schema;

export interface ReadItem extends StoredItem {
  /** Someone has opened it. */
  started: boolean;
}

/** An item as it is read: the only one of a course that was never divided can be of any kind. */
export type ShownItem = Omit<ReadItem, 'kind'> & {
  kind: CourseKindName;
  ltiToolId?: string | null;
  videoId?: string | null;
};

export interface ReadModule {
  id: string;
  /** Null for the one part of a course that was never divided. */
  title: string | null;
  items: ShownItem[];
}

export interface ReadModules {
  courseId: string;
  revision: number;
  modules: ReadModule[];
  canChange: boolean;
}

/** The items of a course with the module each is in, without the removed ones. */
const itemsOf = (tx: Transaction, courseId: string) =>
  tx
    .select({
      moduleId: courseItems.moduleId,
      item: {
        id: courseItems.id,
        kind: courseItems.kind,
        title: courseItems.title,
        description: courseItems.description,
        contentUrl: courseItems.contentUrl,
        completionRule: courseItems.completionRule,
        completionPercent: courseItems.completionPercent,
        durationSeconds: courseItems.durationSeconds,
        launchTargetId: courseItems.launchTargetId,
        started: exists(
          tx.select({ id: attempts.id }).from(attempts).where(eq(attempts.itemId, courseItems.id)),
        ).mapWith(Boolean),
      },
    })
    .from(courseItems)
    .where(and(eq(courseItems.courseId, courseId), isNull(courseItems.removedAt)))
    .orderBy(asc(courseItems.position));

async function dividedInto(tx: Transaction, courseId: string): Promise<ReadModule[]> {
  const modules = await tx
    .select({ id: courseModules.id, title: courseModules.title })
    .from(courseModules)
    .where(eq(courseModules.courseId, courseId))
    .orderBy(asc(courseModules.position));
  const items = await itemsOf(tx, courseId);
  return modules.map((module) => ({
    ...module,
    items: items.filter(({ moduleId }) => moduleId === module.id).map(({ item }) => item),
  }));
}

/** A course that was never divided, as one module with one item. Both have the course's id. */
function asOneModule(course: CourseRow, started: boolean): ReadModule[] {
  const { id, title, kind, completionRule } = course;
  if (kind === null || completionRule === null) {
    return [];
  }
  const { contentUrl, completionPercent, durationSeconds, launchTargetId } = course;
  const { ltiToolId, videoId } = course;
  // What only a whole course has yet.
  const own = { ...(ltiToolId && { ltiToolId }), ...(videoId && { videoId }) };
  const content = { ...own, kind, contentUrl, completionRule, completionPercent, durationSeconds };
  const item = { id, title, description: null, ...content, launchTargetId, started };
  return [{ id, title: null, items: [item] }];
}

/** The modules of a course, for a transaction in which its row and theirs stay as they are. */
export async function readModules(tx: Transaction, course: CourseRow): Promise<ReadModules> {
  const { id: courseId, modulesRevision: revision } = course;
  if (course.hasModules) {
    return { courseId, revision, modules: await dividedInto(tx, courseId), canChange: true };
  }
  const started = await isCourseStarted(tx, courseId);
  const modules = asOneModule(course, started);
  const canDivide = modules.every(({ items }) => items.every(canBeFirstItem));
  return { courseId, revision, modules, canChange: canDivide && !started };
}

export const findCourseModules = (
  db: Database,
  organisationId: string,
  courseId: string,
): Promise<ReadModules | undefined> =>
  db.transaction(
    async (tx) => {
      const [course] = await tx
        .select()
        .from(courses)
        .where(and(eq(courses.id, courseId), eq(courses.organisationId, organisationId)));
      return course && readModules(tx, course);
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );

export interface ModuleTotals {
  modules: number;
  items: number;
}

/** How many modules and items each of these courses has. A course without modules has no entry. */
export async function moduleTotals(
  db: Database,
  rows: readonly Pick<CourseRow, 'id' | 'hasModules'>[],
): Promise<Map<string, ModuleTotals>> {
  const ids = rows.filter((course) => course.hasModules).map((course) => course.id);
  if (ids.length === 0) {
    return new Map();
  }
  const modules = db.$count(courseModules, eq(courseModules.courseId, courses.id));
  const ofCourse = and(eq(courseItems.courseId, courses.id), isNull(courseItems.removedAt));
  const items = db.$count(courseItems, ofCourse);
  const found = await db
    .select({ id: courses.id, modules, items })
    .from(courses)
    .where(inArray(courses.id, ids));
  return new Map(found.map(({ id, ...totals }) => [id, totals]));
}
