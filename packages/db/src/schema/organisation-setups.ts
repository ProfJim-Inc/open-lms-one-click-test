import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';

// A new organisation has no row until its admin finishes setup.
export const organisationSetups = pgTable(
  'organisation_setups',
  {
    organisationId: uuid('organisation_id')
      .primaryKey()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    signIn: text('sign_in', { enum: ['company', 'google', 'password'] }),
    people: text('people', { enum: ['sync', 'first-sign-in', 'csv'] }),
    content: text('content', { enum: ['bring', 'upload', 'empty'] }),
    completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    // Upgraded and sample organisations have finished setup without answering the questions.
    check(
      'organisation_setups_all_or_no_answers',
      sql`num_nonnulls(${t.signIn}, ${t.people}, ${t.content}) in (0, 3)`,
    ),
    check('organisation_setups_sign_in', sql`${t.signIn} in ('company', 'google', 'password')`),
    check('organisation_setups_people', sql`${t.people} in ('sync', 'first-sign-in', 'csv')`),
    check('organisation_setups_content', sql`${t.content} in ('bring', 'upload', 'empty')`),
  ],
);
