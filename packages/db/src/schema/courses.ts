import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { addressChecks, contentChecks, ltiCourseRules } from './course-rules.js';
import { organisations } from './organisations.js';
import { users } from './people.js';

export const COURSE_KINDS = ['link', 'video', 'coach', 'roleplay', 'scorm', 'cmi5', 'lti'] as const;
/**
 * `on_result`: a coach or roleplay runs on its own server, so only what it reports can finish it.
 * `content_reports`: a SCORM or cmi5 package says so itself, through the session it plays in.
 * `tool_reports`: the same as `on_result` for an LTI tool, through the grade service.
 */
export const COMPLETION_RULES = [
  'on_open',
  'on_confirm',
  'watched_share',
  'on_result',
  'content_reports',
  'tool_reports',
] as const;
export const VIDEO_STATES = ['uploading', 'completing', 'ready', 'deleting'] as const;
export const VIDEO_CONTENT_TYPES = ['video/mp4', 'video/webm'] as const;

/** One launchable piece of content. `kind` and what follows are empty until content is added. */
export const courses = pgTable(
  'courses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    /** What it is filed under, as the author typed it. Letter case does not tell two apart. */
    category: text('category'),
    published: boolean('published').notNull().default(false),
    kind: text('kind', { enum: COURSE_KINDS }),
    contentUrl: text('content_url'),
    /** Entered by the author: a length reported by a player could be made up to finish early. */
    durationSeconds: integer('duration_seconds'),
    completionRule: text('completion_rule', { enum: COMPLETION_RULES }),
    completionPercent: integer('completion_percent'),
    /** The id a coach or roleplay server knows the item by; `contentUrl` is then that server. */
    launchTargetId: text('launch_target_id'),
    /** The tool an `lti` course launches; `content_url` is then the link it opens at the tool. */
    ltiToolId: uuid('lti_tool_id'),
    /** An uploaded file, for a video whose source is not an address. */
    videoId: uuid('video_id'),
    /** A picture on another site, shown next to the name. The LMS never requests it itself. */
    thumbnailUrl: text('thumbnail_url'),
    /**
     * True while the course is made of modules: its content is then in `course_modules` and
     * `course_items`, and `kind` and what follows it above stay empty.
     */
    hasModules: boolean('has_modules').notNull().default(false),
    /** One more after each change of its modules: a save from an older one is refused. */
    modulesRevision: integer('modules_revision').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('courses_id_organisation_id_unique').on(t.id, t.organisationId),
    index('courses_org_title').on(t.organisationId, sql`lower(${t.title})`, t.id),
    check('courses_title_length', sql`char_length(${t.title}) between 1 and 200`),
    index('courses_org_category').on(t.organisationId, sql`lower(${t.category})`),
    check('courses_category_length', sql`char_length(${t.category}) between 1 and 60`),
    // No cascade: a file a course plays cannot be deleted from under it.
    foreignKey({
      name: 'courses_video_organisation_fk',
      columns: [t.videoId, t.organisationId],
      foreignColumns: [videos.id, videos.organisationId],
    }),
    ...contentChecks(t),
    ...addressChecks(t),
    ...ltiCourseRules(t),
    // The same bound as MAX_VIDEO_SECONDS in the API's shapes: a whole day.
    check('courses_duration_in_range', sql`${t.durationSeconds} between 1 and 86400`),
    check('courses_modules_or_content', sql`not ${t.hasModules} or ${t.kind} is null`),
    // The database cannot count a course's items: whoever publishes one made of modules does.
    check(
      'courses_published_is_launchable',
      sql`not ${t.published} or ${t.hasModules} or (${t.kind} is not null
        and (${t.kind} <> 'video' or ${t.durationSeconds} is not null))`,
    ),
  ],
);

/**
 * An uploaded video file and the upload that brings it in. A file is in use while a course
 * points at it; any other row that is not uploading is removed with its file by the sweep.
 */
export const videos = pgTable(
  'videos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    // Kept when the course goes, so the sweep still finds the file to delete.
    courseId: uuid('course_id').references((): AnyPgColumn => courses.id, {
      onDelete: 'set null',
    }),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    state: text('state', { enum: VIDEO_STATES }).notNull().default('uploading'),
    storageKey: text('storage_key').notNull().unique(),
    /** The storage's id for the multipart upload, once storage has given one. */
    storageUploadId: text('storage_upload_id'),
    fileName: text('file_name').notNull(),
    byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
    partSize: integer('part_size').notNull(),
    /** Learned from the file's bytes, never from its name or the uploader. */
    contentType: text('content_type', { enum: VIDEO_CONTENT_TYPES }),
    codecs: text('codecs'),
    durationSeconds: integer('duration_seconds'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** While uploading or completing: when the sweep may take the upload away. */
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    readyAt: timestamp('ready_at', { withTimezone: true }),
  },
  (t) => [
    unique('videos_id_organisation_id_unique').on(t.id, t.organisationId),
    index('videos_course').on(t.courseId),
    index('videos_state_expires').on(t.state, t.expiresAt),
    check(
      'videos_state_known',
      sql`${t.state} in ('uploading', 'completing', 'ready', 'deleting')`,
    ),
    check('videos_type_known', sql`${t.contentType} in ('video/mp4', 'video/webm')`),
    check('videos_file_name_length', sql`char_length(${t.fileName}) between 1 and 255`),
    check('videos_byte_size_positive', sql`${t.byteSize} >= 1`),
    check('videos_part_size_s3', sql`${t.partSize} >= 5242880`),
    check('videos_duration_in_range', sql`${t.durationSeconds} between 1 and 86400`),
    check(
      'videos_ready_is_known',
      sql`${t.state} <> 'ready' or (${t.contentType} is not null
        and ${t.durationSeconds} is not null and ${t.readyAt} is not null)`,
    ),
  ],
);

export const enrolments = pgTable(
  'enrolments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // No cascade from the course: Postgres refuses to delete a course people are enrolled in.
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    /** Set at the first completed attempt and kept from then on. */
    completedAt: timestamp('completed_at', { withTimezone: true }),
    /** Set when the enrolment is taken away. The row and its attempts stay for reports. */
    removedAt: timestamp('removed_at', { withTimezone: true }),
    /** Enrolled by a person, not only by a rule. Unknown writers count as by hand, so the row stays. */
    byHand: boolean('by_hand').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // The composite keys make Postgres reject a user and course from different organisations.
  (t) => [
    uniqueIndex('enrolments_user_course').on(t.userId, t.courseId),
    unique('enrolments_id_organisation_id_unique').on(t.id, t.organisationId),
    index('enrolments_user_enrolled').on(t.userId, t.createdAt, t.id),
    index('enrolments_course_enrolled').on(t.courseId, t.createdAt, t.id),
    // The overview's figures, by organisation: enrolled in a period, completed in a period, and
    // the completion rate over enrolments that stand. The person is last, for a unit scope.
    index('enrolments_org_enrolled').on(t.organisationId, t.createdAt, t.userId),
    index('enrolments_org_completed')
      .on(t.organisationId, t.completedAt, t.userId)
      .where(sql`${t.completedAt} is not null`),
    index('enrolments_org_standing')
      .on(t.organisationId, t.courseId, t.userId, t.completedAt)
      .where(sql`${t.removedAt} is null`),
    foreignKey({
      name: 'enrolments_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'enrolments_course_organisation_fk',
      columns: [t.courseId, t.organisationId],
      foreignColumns: [courses.id, courses.organisationId],
    }),
  ],
);
