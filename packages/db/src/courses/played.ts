import { and, eq, isNull, type SQL, sql } from 'drizzle-orm';
import * as schema from '../schema.js';

const { attempts, courseItems, courses } = schema;

/** Joins the item an attempt is at. The course's own attempt has none, so join it from the left. */
export const itemOfAttempt = eq(courseItems.id, attempts.itemId);

/** The kind an attempt plays now: its item's, or its course's. Null once the item was taken out. */
export const playedKind = sql<string | null>`case
  when ${attempts.itemId} is null then ${courses.kind}
  when ${courseItems.removedAt} is null then ${courseItems.kind}
end`;

type Packages = typeof schema.cmi5Packages | typeof schema.scormPackages;

/** The packages of one item, or of a course without modules. Each has its own versions. */
export const packagesOf = (
  packages: Packages,
  courseId: string,
  itemId: string | null,
): SQL | undefined =>
  itemId === null
    ? and(eq(packages.courseId, courseId), isNull(packages.itemId))
    : eq(packages.itemId, itemId);
