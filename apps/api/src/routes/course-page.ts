import { type CourseListQuery } from '@open-lms/contracts';
import { listCourses, type Database, type UnitScope } from '@open-lms/db';
import { decodeCursor, encodeCursor } from '../cursor.js';
import { describeCourses } from './course-answers.js';
import { CourseListKey } from './course-shapes.js';

/** One page of the organisation's courses, or of those people in a scope are enrolled in. */
export async function coursePage(
  db: Database,
  organisationId: string,
  query: CourseListQuery,
  learnersIn?: UnitScope,
) {
  const { cursor, ...filter } = query;
  const after = decodeCursor(CourseListKey, cursor);
  const page = await listCourses(db, { ...filter, after, organisationId, learnersIn });
  const items = await describeCourses(db, organisationId, page.items);
  return { items, nextCursor: encodeCursor(page.next) };
}
