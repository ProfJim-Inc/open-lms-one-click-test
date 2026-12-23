import { and, eq, inArray, sql } from 'drizzle-orm';
import { type PgColumn } from 'drizzle-orm/pg-core';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type CourseRow } from '../authoring.js';
import { type ModulePlan } from './plan.js';
import { type ReadItem } from './read.js';

const { cmi5Packages, courseItems, courseModules, courses, scormPackages } = schema;

type Owner = Pick<CourseRow, 'id' | 'organisationId'>;

const NO_CONTENT = {
  kind: null,
  contentUrl: null,
  completionRule: null,
  completionPercent: null,
  durationSeconds: null,
  launchTargetId: null,
  ltiToolId: null,
} as const;

const sent = (column: PgColumn) => sql.raw(`excluded."${column.name}"`);

// Once an item plays something else, it is no longer the one that was copied from the library.
const stillCopied = sql`case
  when (${courseItems.kind}, ${courseItems.contentUrl}, ${courseItems.launchTargetId})
    is not distinct from
    (${sent(courseItems.kind)}, ${sent(courseItems.contentUrl)}, ${sent(courseItems.launchTargetId)})
  then ${courseItems.libraryItemId}
end`;

const ownedBy = ({ id, organisationId }: Owner) => ({ organisationId, courseId: id });

/**
 * Turns a course into one made of modules: what it held becomes one item in one module, both under
 * the course's own id, and its packages go with the item.
 */
export async function divide(
  tx: Transaction,
  course: CourseRow,
  held: ReadItem | undefined,
): Promise<void> {
  const { id, title } = course;
  const mine = eq(courses.id, id);
  await tx
    .update(courses)
    .set({ ...NO_CONTENT, hasModules: true })
    .where(mine);
  if (!held) {
    return;
  }
  const { started: _started, ...item } = held;
  const place = { ...ownedBy(course), position: 0 };
  await tx.insert(courseModules).values({ ...place, id, title });
  await tx.insert(courseItems).values({ ...place, ...item, moduleId: id });
  await tx.update(scormPackages).set({ itemId: id }).where(eq(scormPackages.courseId, id));
  await tx.update(cmi5Packages).set({ itemId: id }).where(eq(cmi5Packages.courseId, id));
}

async function writeModules(tx: Transaction, course: Owner, plan: ModulePlan): Promise<void> {
  const rows = [...plan.modules.added, ...plan.modules.changed];
  if (rows.length === 0) {
    return;
  }
  await tx
    .insert(courseModules)
    .values(rows.map((row) => ({ ...row, ...ownedBy(course) })))
    .onConflictDoUpdate({
      target: courseModules.id,
      set: {
        title: sent(courseModules.title),
        position: sent(courseModules.position),
        updatedAt: sql`now()`,
      },
    });
}

async function writeItems(tx: Transaction, course: Owner, plan: ModulePlan): Promise<void> {
  const rows = [...plan.items.added, ...plan.items.changed];
  if (rows.length === 0) {
    return;
  }
  await tx
    .insert(courseItems)
    .values(rows.map((row) => ({ ...row, ...ownedBy(course) })))
    .onConflictDoUpdate({
      target: courseItems.id,
      set: {
        moduleId: sent(courseItems.moduleId),
        position: sent(courseItems.position),
        kind: sent(courseItems.kind),
        title: sent(courseItems.title),
        description: sent(courseItems.description),
        contentUrl: sent(courseItems.contentUrl),
        completionRule: sent(courseItems.completionRule),
        completionPercent: sent(courseItems.completionPercent),
        durationSeconds: sent(courseItems.durationSeconds),
        launchTargetId: sent(courseItems.launchTargetId),
        libraryItemId: stillCopied,
        updatedAt: sql`now()`,
      },
    });
}

async function removeItems(
  tx: Transaction,
  course: Owner,
  removed: readonly string[],
  started: ReadonlySet<string>,
): Promise<void> {
  const ofCourse = eq(courseItems.courseId, course.id);
  const hidden = removed.filter((id) => started.has(id));
  const gone = removed.filter((id) => !started.has(id));
  if (hidden.length > 0) {
    await tx
      .update(courseItems)
      .set({ moduleId: null, removedAt: sql`now()` })
      .where(and(ofCourse, inArray(courseItems.id, hidden)));
  }
  if (gone.length > 0) {
    await tx.delete(courseItems).where(and(ofCourse, inArray(courseItems.id, gone)));
  }
}

/** Writes a plan. Modules are deleted last: one takes along the items that are still in it. */
export async function writePlan(
  tx: Transaction,
  course: Owner,
  plan: ModulePlan,
  started: ReadonlySet<string>,
): Promise<void> {
  await writeModules(tx, course, plan);
  await writeItems(tx, course, plan);
  await removeItems(tx, course, plan.items.removed, started);
  const { removed } = plan.modules;
  if (removed.length > 0) {
    const ofCourse = eq(courseModules.courseId, course.id);
    await tx.delete(courseModules).where(and(ofCourse, inArray(courseModules.id, removed)));
  }
}
