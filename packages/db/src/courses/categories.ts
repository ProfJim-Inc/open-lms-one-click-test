import { eq, lte, sql } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { type CourseRow } from './authoring.js';

const { courses } = schema;

export interface CourseCategoryRow {
  /** Null for the courses without one. Of several spellings, the first in the alphabet. */
  category: string | null;
  count: number;
  courses: CourseRow[];
}

/** Every category in use by name, each with its first courses by title. Those without come last. */
export async function listCourseCategories(
  db: Database,
  organisationId: string,
  perCategory: number,
): Promise<CourseCategoryRow[]> {
  const key = sql`lower(${courses.category})`;
  const ranked = db.$with('ranked').as(
    db
      .select({
        id: courses.id,
        key: sql<string | null>`${key}`.as('category_key'),
        name: sql<string | null>`min(${courses.category}) over (partition by ${key})`.as('name'),
        total: sql<number>`count(*) over (partition by ${key})`.mapWith(Number).as('total'),
        place: sql<number>`row_number() over (
          partition by ${key} order by lower(${courses.title}), ${courses.id})`
          .mapWith(Number)
          .as('place'),
      })
      .from(courses)
      .where(eq(courses.organisationId, organisationId)),
  );
  const rows = await db
    .with(ranked)
    .select({ course: courses, name: ranked.name, total: ranked.total })
    .from(ranked)
    .innerJoin(courses, eq(courses.id, ranked.id))
    .where(lte(ranked.place, perCategory))
    .orderBy(sql`${ranked.key} asc nulls last`, ranked.place);
  const found: CourseCategoryRow[] = [];
  for (const { course, name, total } of rows) {
    const last = found.at(-1);
    if (last && last.category === name) {
      last.courses.push(course);
    } else {
      found.push({ category: name, count: total, courses: [course] });
    }
  }
  return found;
}
