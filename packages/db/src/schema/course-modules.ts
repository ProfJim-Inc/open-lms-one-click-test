import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { contentChecks } from './content-checks.js';
import { httpAddress } from './course-rules.js';
import { COMPLETION_RULES, courses } from './courses.js';
import { libraryItems } from './library-items.js';
import { organisations } from './organisations.js';

/** What an item can be. An LTI tool is not one yet: what it reports goes to a whole course. */
export const ITEM_KINDS = ['link', 'video', 'coach', 'roleplay', 'scorm', 'cmi5'] as const;

/** The same bounds as the API's shapes. A place is counted from 0, so it also holds the bound. */
export const MAX_COURSE_MODULES = 50;
export const MAX_MODULE_ITEMS = 100;
export const MAX_COURSE_ITEMS = 200;

const lastPlace = (count: number) => sql.raw(String(count - 1));

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** One part of a course: a skill or a topic. Its items are in `course_items`. */
export const courseModules = pgTable(
  'course_modules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id').notNull(),
    title: text('title').notNull(),
    /** Its place in the course, from 0. Every save writes the places of the whole course. */
    position: integer('position').notNull(),
    ...timestamps,
  },
  (t) => [
    // Target for the key that keeps an item in a module of its own course.
    unique('course_modules_id_course_id_unique').on(t.id, t.courseId),
    index('course_modules_course_position').on(t.courseId, t.position),
    foreignKey({
      name: 'course_modules_course_organisation_fk',
      columns: [t.courseId, t.organisationId],
      foreignColumns: [courses.id, courses.organisationId],
    }).onDelete('cascade'),
    check('course_modules_title_length', sql`char_length(${t.title}) between 1 and 200`),
    check(
      'course_modules_position_in_range',
      sql`${t.position} between 0 and ${lastPlace(MAX_COURSE_MODULES)}`,
    ),
  ],
);

/**
 * One thing to do in a module, with the columns a course has for its own content. Its id stays the
 * same for as long as it is kept. One that people have started is not deleted: it leaves its
 * module, so what they did stays.
 */
export const courseItems = pgTable(
  'course_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id').notNull(),
    /** Empty once it is removed. */
    moduleId: uuid('module_id'),
    kind: text('kind', { enum: ITEM_KINDS }).notNull(),
    title: text('title').notNull(),
    description: text('description'),
    /** Its place in the module, from 0. */
    position: integer('position').notNull(),
    contentUrl: text('content_url'),
    /** Entered by the author, as for a video course; empty until it is known. */
    durationSeconds: integer('duration_seconds'),
    completionRule: text('completion_rule', { enum: COMPLETION_RULES }).notNull(),
    completionPercent: integer('completion_percent'),
    launchTargetId: text('launch_target_id'),
    /** Where its content was copied from. A later change there does not reach this item. */
    libraryItemId: uuid('library_item_id'),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    // Target for the keys that keep an attempt and a package in the item's organisation.
    unique('course_items_id_organisation_id_unique').on(t.id, t.organisationId),
    // One index for a course's items in order, and for both keys below when a parent goes.
    index('course_items_course_module_position').on(t.courseId, t.moduleId, t.position),
    foreignKey({
      name: 'course_items_course_organisation_fk',
      columns: [t.courseId, t.organisationId],
      foreignColumns: [courses.id, courses.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'course_items_module_course_fk',
      columns: [t.moduleId, t.courseId],
      foreignColumns: [courseModules.id, courseModules.courseId],
    }).onDelete('cascade'),
    // The migration sets only `library_item_id` to null: the organisation stays.
    foreignKey({
      name: 'course_items_library_item_organisation_fk',
      columns: [t.libraryItemId, t.organisationId],
      foreignColumns: [libraryItems.id, libraryItems.organisationId],
    }).onDelete('set null'),
    index('course_items_library_item')
      .on(t.libraryItemId, t.courseId)
      .where(sql`${t.libraryItemId} is not null`),
    check('course_items_title_length', sql`char_length(${t.title}) between 1 and 200`),
    check('course_items_description_length', sql`char_length(${t.description}) <= 500`),
    check(
      'course_items_kind_known',
      sql`${t.kind} in ('link', 'video', 'coach', 'roleplay', 'scorm', 'cmi5')`,
    ),
    check(
      'course_items_removed_leaves',
      sql`(${t.removedAt} is null) = (${t.moduleId} is not null)`,
    ),
    check(
      'course_items_position_in_range',
      sql`${t.position} between 0 and ${lastPlace(MAX_MODULE_ITEMS)}`,
    ),
    check('course_items_content_url_http', httpAddress(t.contentUrl)),
    check('course_items_duration_in_range', sql`${t.durationSeconds} between 1 and 86400`),
    ...contentChecks('course_items', t),
  ],
);
