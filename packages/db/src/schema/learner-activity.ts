import { foreignKey, index, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';
import { users } from './people.js';

/**
 * When a person last learned: opened a course, reported progress or confirmed they were done.
 * Kept apart from `attempts`, which has no index on purpose so a progress report stays a cheap
 * in-place update; this table is written at most once an hour per person.
 */
export const learnerActivity = pgTable(
  'learner_activity',
  {
    userId: uuid('user_id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    foreignKey({
      name: 'learner_activity_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    index('learner_activity_org_last_active').on(t.organisationId, t.lastActiveAt, t.userId),
  ],
);
