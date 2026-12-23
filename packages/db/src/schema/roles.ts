import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { orgUnits } from './org-units.js';
import { organisations } from './organisations.js';
import { users } from './people.js';

/** A role a person holds: over the whole organisation, or over one unit when `orgUnitId` is set. */
export const roleAssignments = pgTable(
  'role_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull(),
    /** Free text on purpose: the role list is kept in code, so a new role needs no migration. */
    role: text('role').notNull(),
    orgUnitId: uuid('org_unit_id'),
    /** Who gave the role (`manual`, a sign-in group mapping), so each removes only its own. */
    source: text('source').notNull().default('manual'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'role_assignments_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'role_assignments_unit_organisation_fk',
      columns: [t.orgUnitId, t.organisationId],
      foreignColumns: [orgUnits.id, orgUnits.organisationId],
    }).onDelete('cascade'),
    unique('role_assignments_user_role_scope_source')
      .on(t.userId, t.role, t.orgUnitId, t.source)
      .nullsNotDistinct(),
    index('role_assignments_org_unit').on(t.orgUnitId),
    index('role_assignments_org_role').on(t.organisationId, t.role),
    // The one role the database knows by name: it is about the whole install, never one unit.
    check(
      'role_assignments_it_admin_not_over_unit',
      sql`${t.orgUnitId} is null or ${t.role} <> 'it_admin'`,
    ),
  ],
);
