import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { courses } from './courses.js';
import { organisations } from './organisations.js';

/** The most courses one path can hold. */
export const MAX_PATH_COURSES = 50;

/** Several courses in an order, given to people together and with one due date. */
export const learningPaths = pgTable(
  'learning_paths',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('learning_paths_id_organisation_id_unique').on(t.id, t.organisationId),
    index('learning_paths_org_title').on(t.organisationId, sql`lower(${t.title})`, t.id),
    check('learning_paths_title_length', sql`char_length(${t.title}) between 1 and 200`),
    check('learning_paths_description_length', sql`char_length(${t.description}) <= 5000`),
  ],
);

export const learningPathCourses = pgTable(
  'learning_path_courses',
  {
    pathId: uuid('path_id').notNull(),
    courseId: uuid('course_id').notNull(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    /** Where the course comes in the path, from 0. Only the order is a promise. */
    position: integer('position').notNull(),
  },
  (t) => [
    primaryKey({ name: 'learning_path_courses_pk', columns: [t.pathId, t.courseId] }),
    foreignKey({
      name: 'learning_path_courses_path_organisation_fk',
      columns: [t.pathId, t.organisationId],
      foreignColumns: [learningPaths.id, learningPaths.organisationId],
    }).onDelete('cascade'),
    // A course can only be deleted while nobody was ever enrolled, so this takes no one's course.
    foreignKey({
      name: 'learning_path_courses_course_organisation_fk',
      columns: [t.courseId, t.organisationId],
      foreignColumns: [courses.id, courses.organisationId],
    }).onDelete('cascade'),
    index('learning_path_courses_course').on(t.courseId),
    check(
      'learning_path_courses_position_range',
      sql`${t.position} between 0 and ${sql.raw(String(MAX_PATH_COURSES - 1))}`,
    ),
  ],
);
