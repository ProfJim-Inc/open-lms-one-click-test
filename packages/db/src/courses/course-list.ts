import { and, asc, eq, ilike, isNull, sql } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { type UnitScope } from '../unit-scope.js';
import { type CourseKindName, type CourseRow } from './authoring.js';
import { courseInScope } from './course-scope.js';
import { likePattern, toPage, type Page } from './paging.js';

const { courses } = schema;

/** The last row of a page: the next page starts after it. */
export interface CourseListKey {
  title: string;
  id: string;
}

export interface CourseFilter {
  organisationId: string;
  search?: string;
  published?: boolean;
  kind?: CourseKindName;
  /** In any letter case; empty for the courses that have none. */
  category?: string;
  /** Only courses this scope covers: those people in it are or were enrolled in. */
  learnersIn?: UnitScope;
  after?: CourseListKey;
  limit: number;
}

const sortTitle = sql<string>`lower(${courses.title})`;

function inCategory(category: string | undefined) {
  if (category === undefined) {
    return undefined;
  }
  return category === ''
    ? isNull(courses.category)
    : eq(sql`lower(${courses.category})`, sql`lower(${category})`);
}

/** Ordered by title without regard to case; searched and paged by the database. */
export async function listCourses(
  db: Database,
  filter: CourseFilter,
): Promise<Page<CourseRow, CourseListKey>> {
  const { after } = filter;
  const rows = await db
    .select({ course: courses, sortTitle })
    .from(courses)
    .where(
      and(
        eq(courses.organisationId, filter.organisationId),
        filter.search ? ilike(courses.title, likePattern(filter.search)) : undefined,
        filter.published === undefined ? undefined : eq(courses.published, filter.published),
        filter.kind ? eq(courses.kind, filter.kind) : undefined,
        inCategory(filter.category),
        filter.learnersIn && courseInScope(filter.learnersIn, courses.id),
        after ? sql`(${sortTitle}, ${courses.id}) > (${after.title}, ${after.id})` : undefined,
      ),
    )
    .orderBy(asc(sortTitle), asc(courses.id))
    .limit(filter.limit + 1);
  const page = toPage(rows, filter.limit, (row) => ({ title: row.sortTitle, id: row.course.id }));
  return { items: page.items.map((row) => row.course), next: page.next };
}
