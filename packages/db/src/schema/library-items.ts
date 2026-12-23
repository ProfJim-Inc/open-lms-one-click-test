import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { contentChecks } from './content-checks.js';
import { httpAddress } from './course-rules.js';
import { COMPLETION_RULES } from './courses.js';
import { organisations } from './organisations.js';
import { users } from './people.js';

/** Not a SCORM or cmi5 package: its files belong to the course it was uploaded to. */
export const LIBRARY_KINDS = ['link', 'video', 'coach', 'roleplay'] as const;

/**
 * Something an author can add to any course of the organisation. Adding it copies it into the
 * course, so a change here never changes a course people are taking.
 */
export const libraryItems = pgTable(
  'library_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: LIBRARY_KINDS }).notNull(),
    title: text('title').notNull(),
    description: text('description'),
    contentUrl: text('content_url').notNull(),
    durationSeconds: integer('duration_seconds'),
    completionRule: text('completion_rule', { enum: COMPLETION_RULES }).notNull(),
    completionPercent: integer('completion_percent'),
    launchTargetId: text('launch_target_id'),
    /** A picture on another site, as for a course. The LMS never requests it itself. */
    thumbnailUrl: text('thumbnail_url'),
    addedBy: uuid('added_by').references(() => users.id, { onDelete: 'set null' }),
    /** Set while it is put away: it is no longer offered, and courses that have it keep it. */
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    // Target for the key that keeps a course's item in the organisation of what it was copied from.
    unique('library_items_id_organisation_id_unique').on(t.id, t.organisationId),
    // The list's order. Postgres puts nulls first when descending.
    index('library_items_org_newest').on(
      t.organisationId,
      t.createdAt.desc().nullsFirst(),
      t.id.desc().nullsFirst(),
    ),
    index('library_items_added_by').on(t.addedBy),
    check('library_items_title_length', sql`char_length(${t.title}) between 1 and 200`),
    check('library_items_description_length', sql`char_length(${t.description}) <= 500`),
    check('library_items_kind_known', sql`${t.kind} in ('link', 'video', 'coach', 'roleplay')`),
    check('library_items_content_url_http', httpAddress(t.contentUrl)),
    check('library_items_thumbnail_url_http', httpAddress(t.thumbnailUrl)),
    check('library_items_duration_in_range', sql`${t.durationSeconds} between 1 and 86400`),
    ...contentChecks('library_items', t),
  ],
);
