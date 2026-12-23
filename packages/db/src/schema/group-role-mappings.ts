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

/** An exact group path from the sign-in provider can give several roles or scopes. */
export const groupRoleMappings = pgTable(
  'group_role_mappings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    groupPath: text('group_path').notNull(),
    role: text('role').notNull(),
    orgUnitId: uuid('org_unit_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('group_role_mappings_grant_unique')
      .on(t.organisationId, t.groupPath, t.role, t.orgUnitId)
      .nullsNotDistinct(),
    foreignKey({
      name: 'group_role_mappings_unit_organisation_fk',
      columns: [t.orgUnitId, t.organisationId],
      foreignColumns: [orgUnits.id, orgUnits.organisationId],
    }).onDelete('cascade'),
    index('group_role_mappings_unit').on(t.orgUnitId),
    check(
      'group_role_mappings_it_admin_not_over_unit',
      sql`${t.orgUnitId} is null or ${t.role} <> 'it_admin'`,
    ),
  ],
);
