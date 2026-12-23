import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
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

/** One uploaded cmi5 package. New attempts play the highest version, others the one they began. */
export const cmi5Packages = pgTable(
  'cmi5_packages',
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
    title: text('title').notNull(),
    /** `cmi5.xml` as the standards library reads it. */
    structure: json('structure').$type<unknown>().notNull(),
    warnings: jsonb('warnings').$type<string[]>().notNull().default([]),
    fileCount: integer('file_count').notNull(),
    totalBytes: bigint('total_bytes', { mode: 'number' }).notNull(),
    /** Where the files are in storage, ending in `/`. */
    storagePrefix: text('storage_prefix').notNull(),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('cmi5_packages_course_version')
      .on(t.courseId, t.version)
      .where(sql`${t.itemId} is null`),
    uniqueIndex('cmi5_packages_item_version')
      .on(t.itemId, t.version)
      .where(sql`${t.itemId} is not null`),
    index('cmi5_packages_course').on(t.courseId),
    unique('cmi5_packages_id_organisation_id_unique').on(t.id, t.organisationId),
    index('cmi5_packages_uploaded_by').on(t.uploadedBy),
    foreignKey({
      name: 'cmi5_packages_item_organisation_fk',
      columns: [t.itemId, t.organisationId],
      foreignColumns: [courseItems.id, courseItems.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'cmi5_packages_course_organisation_fk',
      columns: [t.courseId, t.organisationId],
      foreignColumns: [courses.id, courses.organisationId],
    }).onDelete('cascade'),
    check('cmi5_packages_version_positive', sql`${t.version} >= 1`),
  ],
);

/** The files of a package. Content is served by looking here, never by a name from a request. */
export const cmi5PackageFiles = pgTable(
  'cmi5_package_files',
  {
    packageId: uuid('package_id')
      .notNull()
      .references(() => cmi5Packages.id, { onDelete: 'cascade' }),
    /** The path without regard to case or to how its accents are written. */
    pathKey: text('path_key').notNull(),
    path: text('path').notNull(),
    size: bigint('size', { mode: 'number' }).notNull(),
    contentType: text('content_type').notNull(),
  },
  (t) => [primaryKey({ columns: [t.packageId, t.pathKey] })],
);

/** An attempt at a cmi5 course, as cmi5 knows it: the id is the registration in its statements. */
export const cmi5Registrations = pgTable(
  'cmi5_registrations',
  {
    id: uuid('id').primaryKey(),
    attemptId: uuid('attempt_id').notNull(),
    organisationId: uuid('organisation_id').notNull(),
    packageId: uuid('package_id').notNull(),
    // `json`, not `jsonb`: content may send text with characters that `jsonb` refuses to store.
    /** What the standards library knows about it. Only written while the attempt is held. */
    record: json('record').$type<unknown>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('cmi5_registrations_attempt_unique').on(t.attemptId),
    unique('cmi5_registrations_id_organisation_id_unique').on(t.id, t.organisationId),
    index('cmi5_registrations_package').on(t.packageId),
    foreignKey({
      name: 'cmi5_registrations_attempt_organisation_fk',
      columns: [t.attemptId, t.organisationId],
      foreignColumns: [attempts.id, attempts.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'cmi5_registrations_package_organisation_fk',
      columns: [t.packageId, t.organisationId],
      foreignColumns: [cmi5Packages.id, cmi5Packages.organisationId],
    }).onDelete('cascade'),
  ],
);

/** One launch. Its id is the cmi5 session id. No secret is here, only what recognises one. */
export const cmi5Launches = pgTable(
  'cmi5_launches',
  {
    id: uuid('id').primaryKey(),
    registrationId: uuid('registration_id')
      .notNull()
      .references(() => cmi5Registrations.id, { onDelete: 'cascade' }),
    /** For the package's files, whose address holds the token. */
    tokenHash: text('token_hash').notNull(),
    /** Names the grant in the fetch address and in the content's sign-in. */
    grantId: text('grant_id').notNull(),
    grant: json('grant').$type<unknown>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    unique('cmi5_launches_token_hash_unique').on(t.tokenHash),
    unique('cmi5_launches_grant_id_unique').on(t.grantId),
    index('cmi5_launches_registration').on(t.registrationId),
    check('cmi5_launches_sha256', sql`${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
  ],
);
