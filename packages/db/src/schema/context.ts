import { sql, type SQL } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';
import { users } from './people.js';

// Same lists as ContextField and ContextSource in @open-lms/contracts; the API tests keep them equal.
export const CONTEXT_FIELDS = [
  'role',
  'team',
  'skills',
  'accounts',
  'deals',
  'docs',
  'tickets',
] as const;
export const CONTEXT_SOURCES = ['hr', 'crm', 'docs', 'tickets'] as const;

const quoted = (values: readonly string[]): string => values.map((v) => `'${v}'`).join(', ');

const isKnownSource = (column: SQL | AnyPgColumn): SQL =>
  sql`${column} in (${sql.raw(quoted(CONTEXT_SOURCES))})`;

// A CHECK cannot run a subquery, so "no repeats" is spelled out once per known field.
const eachFieldAtMostOnce = CONTEXT_FIELDS.map(
  (field) => `cardinality(array_positions("allowed_fields", '${field}')) <= 1`,
).join(' and ');

/** Which learner fields one item may receive. No row means the item gets nothing. */
export const contextPolicies = pgTable(
  'context_policies',
  {
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    // No foreign key yet: coaches, roleplays and assessments get their table in module 5.
    itemId: uuid('item_id').notNull(),
    allowedFields: text('allowed_fields', { enum: CONTEXT_FIELDS }).array().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ name: 'context_policies_pk', columns: [t.organisationId, t.itemId] }),
    check(
      'context_policies_allowed_fields_known',
      sql`${t.allowedFields} <@ array[${sql.raw(quoted(CONTEXT_FIELDS))}]::text[]`,
    ),
    check('context_policies_allowed_fields_once', sql.raw(eachFieldAtMostOnce)),
  ],
);

/**
 * A learner's current yes or no for one outside source. No row means no consent. Written only
 * through `recordConsent`, which also appends the answer to `consent_events`.
 */
export const consents = pgTable(
  'consents',
  {
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull(),
    source: text('source', { enum: CONTEXT_SOURCES }).notNull(),
    granted: boolean('granted').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ name: 'consents_pk', columns: [t.userId, t.source] }),
    foreignKey({
      name: 'consents_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    check('consents_source_known', isKnownSource(t.source)),
  ],
);

/**
 * Every consent answer ever given, never changed: a trigger in migration 0008 rejects UPDATE.
 * Rows go only when their organisation is deleted.
 */
export const consentEvents = pgTable(
  'consent_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    // No foreign key to users: the evidence of a consent must outlive the person it is about.
    userId: uuid('user_id').notNull(),
    source: text('source', { enum: CONTEXT_SOURCES }).notNull(),
    granted: boolean('granted').notNull(),
    /** Who recorded the answer; null when the learner gave it. No foreign key, as for `user_id`. */
    actorId: uuid('actor_id'),
    /** Which version of the consent notice text the learner was shown. */
    noticeVersion: text('notice_version').notNull(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('consent_events_org_user_source_recorded').on(
      t.organisationId,
      t.userId,
      t.source,
      t.recordedAt,
    ),
    check('consent_events_source_known', isKnownSource(t.source)),
  ],
);
