import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { attempts } from './attempts.js';
import { courseItems } from './course-modules.js';
import { courses } from './courses.js';
import { organisations } from './organisations.js';
import { users } from './people.js';

export const SCORM_VERSIONS = ['1.2', '2004'] as const;
export const SCORM_SUCCESS = ['passed', 'failed', 'unknown'] as const;

/** One uploaded package. A course plays its highest version; older ones stay for open attempts. */
export const scormPackages = pgTable(
  'scorm_packages',
  {
    /** Chosen before the files are stored: it is part of where they are. */
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id').notNull(),
    /** The item that plays it. Empty for the content of a course without modules. */
    itemId: uuid('item_id'),
    /** Counted for the item, or for the course when there is none. */
    version: integer('version').notNull(),
    scormVersion: text('scorm_version', { enum: SCORM_VERSIONS }).notNull(),
    title: text('title').notNull(),
    /** The launch address inside the package, with its parameters. */
    launchHref: text('launch_href').notNull(),
    /** What the manifest's item gives every session, in the standards library's terms. */
    settings: json('settings').$type<Record<string, unknown>>().notNull(),
    warnings: jsonb('warnings').$type<string[]>().notNull().default([]),
    fileCount: integer('file_count').notNull(),
    totalBytes: bigint('total_bytes', { mode: 'number' }).notNull(),
    /** Where the files are in storage, ending in `/`. */
    storagePrefix: text('storage_prefix').notNull(),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('scorm_packages_course_version')
      .on(t.courseId, t.version)
      .where(sql`${t.itemId} is null`),
    uniqueIndex('scorm_packages_item_version')
      .on(t.itemId, t.version)
      .where(sql`${t.itemId} is not null`),
    index('scorm_packages_course').on(t.courseId),
    unique('scorm_packages_id_organisation_id_unique').on(t.id, t.organisationId),
    index('scorm_packages_uploaded_by').on(t.uploadedBy),
    foreignKey({
      name: 'scorm_packages_item_organisation_fk',
      columns: [t.itemId, t.organisationId],
      foreignColumns: [courseItems.id, courseItems.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'scorm_packages_course_organisation_fk',
      columns: [t.courseId, t.organisationId],
      foreignColumns: [courses.id, courses.organisationId],
    }).onDelete('cascade'),
    check('scorm_packages_version_positive', sql`${t.version} >= 1`),
    check('scorm_packages_scorm_version_known', sql`${t.scormVersion} in ('1.2', '2004')`),
  ],
);

/** The files of a package. Content is served by looking here, never by a name from a request. */
export const scormPackageFiles = pgTable(
  'scorm_package_files',
  {
    packageId: uuid('package_id')
      .notNull()
      .references(() => scormPackages.id, { onDelete: 'cascade' }),
    /** The path without regard to case or to how its accents are written. */
    pathKey: text('path_key').notNull(),
    path: text('path').notNull(),
    size: bigint('size', { mode: 'number' }).notNull(),
    contentType: text('content_type').notNull(),
  },
  (t) => [primaryKey({ columns: [t.packageId, t.pathKey] })],
);

/** What an attempt at a SCORM course has besides its `attempts` row: the content's own data. */
export const scormAttempts = pgTable(
  'scorm_attempts',
  {
    attemptId: uuid('attempt_id').primaryKey(),
    organisationId: uuid('organisation_id').notNull(),
    packageId: uuid('package_id').notNull(),
    /** The launch whose session this is. */
    launchId: uuid('launch_id').notNull(),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
    // `json`, not `jsonb`: content may set text with characters that `jsonb` refuses to store.
    /**
     * What the session was given when it opened; null for new data. Once its content sets a status
     * itself, that status is blank here: what is left was only given back from an earlier round.
     */
    base: json('base'),
    /** The last state it committed; null until its first commit. */
    live: json('live'),
    /** Counts the times this launch's page was opened: only the latest one saves. */
    page: integer('page').notNull().default(0),
    /** How many of the session's calls are in `live`, so none is applied twice. */
    applied: integer('applied').notNull().default(0),
    finished: boolean('finished').notNull().default(false),
    /** Time spent before the content's current data began: its own total starts from zero. */
    secondsBefore: doublePrecision('seconds_before').notNull().default(0),
    /** Time of the open session, as of its last commit, that its content did not report. */
    unreportedSeconds: doublePrecision('unreported_seconds').notNull().default(0),
    success: text('success', { enum: SCORM_SUCCESS }).notNull().default('unknown'),
    scoreRaw: doublePrecision('score_raw'),
    scoreScaled: doublePrecision('score_scaled'),
  },
  (t) => [
    index('scorm_attempts_package').on(t.packageId),
    foreignKey({
      name: 'scorm_attempts_attempt_organisation_fk',
      columns: [t.attemptId, t.organisationId],
      foreignColumns: [attempts.id, attempts.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'scorm_attempts_package_organisation_fk',
      columns: [t.packageId, t.organisationId],
      foreignColumns: [scormPackages.id, scormPackages.organisationId],
    }).onDelete('cascade'),
    check('scorm_attempts_applied_not_negative', sql`${t.applied} >= 0`),
    check('scorm_attempts_success_known', sql`${t.success} in ('passed', 'failed', 'unknown')`),
  ],
);

/** A launch's address on the content origin: whoever holds the token plays as this attempt. */
export const scormLaunches = pgTable(
  'scorm_launches',
  {
    id: uuid('id').primaryKey(),
    attemptId: uuid('attempt_id')
      .notNull()
      .references(() => scormAttempts.attemptId, { onDelete: 'cascade' }),
    packageId: uuid('package_id')
      .notNull()
      .references(() => scormPackages.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    unique('scorm_launches_token_hash_unique').on(t.tokenHash),
    index('scorm_launches_attempt').on(t.attemptId),
    index('scorm_launches_package').on(t.packageId),
    check('scorm_launches_sha256', sql`${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
  ],
);
