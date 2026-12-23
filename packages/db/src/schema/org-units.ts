import { sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';
import { users } from './people.js';

/** The organisation tree: divisions, teams and anything nested under them. */
export const orgUnits = pgTable(
  'org_units',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    parentId: uuid('parent_id'),
    kind: text('kind', { enum: ['division', 'team'] }).notNull(),
    name: text('name').notNull(),
    /** Who created the unit and its id there, so a sync finds the unit it made. */
    source: text('source').notNull().default('manual'),
    sourceId: text('source_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('org_units_id_organisation_id_unique').on(t.id, t.organisationId),
    // No action, not restrict: deleting an organisation removes parents and children together.
    foreignKey({
      name: 'org_units_parent_organisation_fk',
      columns: [t.parentId, t.organisationId],
      foreignColumns: [t.id, t.organisationId],
    }),
    index('org_units_org_parent').on(t.organisationId, t.parentId, t.name, t.id),
    uniqueIndex('org_units_org_source_source_id').on(t.organisationId, t.source, t.sourceId),
    // Only units made by hand: a sync may send two units with one name under one parent.
    uniqueIndex('org_units_manual_top_name')
      .on(t.organisationId, sql`lower(${t.name})`)
      .where(sql`${t.source} = 'manual' and ${t.parentId} is null`),
    uniqueIndex('org_units_manual_sibling_name')
      .on(t.parentId, sql`lower(${t.name})`)
      .where(sql`${t.source} = 'manual' and ${t.parentId} is not null`),
    check('org_units_name_length', sql`char_length(${t.name}) between 1 and 200`),
    check('org_units_kind_known', sql`${t.kind} in ('division', 'team')`),
    // Only the direct case. Longer loops are refused by the trigger that keeps `org_unit_ancestors`.
    check('org_units_not_own_parent', sql`${t.parentId} <> ${t.id}`),
  ],
);

/**
 * What a unit name is ordered by. The `C` collation makes only A to Z small and compares what is
 * left byte by byte, so the order is the same on every install, whatever language its database
 * was made with: a screen can put a unit in its place without asking again. The same rule is
 * `compareOrgUnits` in the contracts.
 */
export const orgUnitSortKeyOf = (name: SQLWrapper): SQL<string> =>
  sql<string>`lower(${name}::text collate "C")`;

// The order of the units under one parent: by name, whatever the case of A to Z.
export const orgUnitSortName = orgUnitSortKeyOf(orgUnits.name);

export const orgUnitMembers = pgTable(
  'org_unit_members',
  {
    orgUnitId: uuid('org_unit_id').notNull(),
    userId: uuid('user_id').notNull(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    /** Who wrote the row: `manual`, or the sync that owns it. Each removes only its own. */
    source: text('source').notNull().default('manual'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // One row per source: a person placed by hand stays when a sync stops listing them.
    primaryKey({ name: 'org_unit_members_pk', columns: [t.orgUnitId, t.userId, t.source] }),
    foreignKey({
      name: 'org_unit_members_unit_organisation_fk',
      columns: [t.orgUnitId, t.organisationId],
      foreignColumns: [orgUnits.id, orgUnits.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'org_unit_members_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    index('org_unit_members_user').on(t.userId),
  ],
);
