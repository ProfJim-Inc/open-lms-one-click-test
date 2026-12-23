import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';

// Rows are only added: a trigger in the migration refuses the rest.
export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    // The record outlives the person or token that made the change.
    actorId: uuid('actor_id'),
    actorType: text('actor_type', { enum: ['person', 'scim_token'] })
      .notNull()
      .default('person'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    requestId: text('request_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // Postgres puts nulls first when descending, so this is what a plain `order by ... desc` reads.
  (t) => [
    check('audit_events_actor_type', sql`${t.actorType} in ('person', 'scim_token')`),
    index('audit_events_org_newest').on(
      t.organisationId,
      t.createdAt.desc().nullsFirst(),
      t.id.desc().nullsFirst(),
    ),
    index('audit_events_org_target').on(
      t.organisationId,
      t.targetType,
      t.targetId,
      t.createdAt.desc().nullsFirst(),
      t.id.desc().nullsFirst(),
    ),
    // One per filter of the audit log, each in page order, so a page stops when it is full.
    index('audit_events_org_actor').on(
      t.organisationId,
      t.actorId,
      t.createdAt.desc().nullsFirst(),
      t.id.desc().nullsFirst(),
    ),
    index('audit_events_org_actor_type').on(
      t.organisationId,
      t.actorType,
      t.createdAt.desc().nullsFirst(),
      t.id.desc().nullsFirst(),
    ),
    index('audit_events_org_action').on(
      t.organisationId,
      t.action,
      t.createdAt.desc().nullsFirst(),
      t.id.desc().nullsFirst(),
    ),
  ],
);
