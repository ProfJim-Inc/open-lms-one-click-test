import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { orgUnits } from './org-units.js';
import { organisations } from './organisations.js';

/** How many levels the tree may have; a top-level unit is level 1. */
export const MAX_ORG_UNIT_LEVELS = 16;

/**
 * Every unit paired with itself (depth 0) and with each unit above it. Kept by the triggers on
 * `org_units`, whoever writes there; nothing else may write here.
 */
export const orgUnitAncestors = pgTable(
  'org_unit_ancestors',
  {
    organisationId: uuid('organisation_id').notNull(),
    ancestorId: uuid('ancestor_id').notNull(),
    descendantId: uuid('descendant_id').notNull(),
    depth: integer('depth').notNull(),
  },
  (t) => [
    primaryKey({ name: 'org_unit_ancestors_pk', columns: [t.descendantId, t.ancestorId] }),
    foreignKey({
      name: 'org_unit_ancestors_ancestor_organisation_fk',
      columns: [t.ancestorId, t.organisationId],
      foreignColumns: [orgUnits.id, orgUnits.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'org_unit_ancestors_descendant_organisation_fk',
      columns: [t.descendantId, t.organisationId],
      foreignColumns: [orgUnits.id, orgUnits.organisationId],
    }).onDelete('cascade'),
    index('org_unit_ancestors_ancestor').on(t.ancestorId, t.descendantId),
    unique('org_unit_ancestors_one_per_depth').on(t.descendantId, t.depth),
    check(
      'org_unit_ancestors_max_depth',
      sql`${t.depth} >= 0 and ${t.depth} < ${sql.raw(String(MAX_ORG_UNIT_LEVELS))}`,
    ),
    check(
      'org_unit_ancestors_self_at_zero',
      sql`(${t.depth} = 0) = (${t.ancestorId} = ${t.descendantId})`,
    ),
  ],
);

/**
 * One row per organisation, updated by every change to the shape of its tree. A transaction
 * that started before another one's change (repeatable read and above) fails on this row
 * instead of working from the tree as it was.
 */
export const orgUnitTreeVersions = pgTable('org_unit_tree_versions', {
  organisationId: uuid('organisation_id')
    .primaryKey()
    .references(() => organisations.id, { onDelete: 'cascade' }),
  version: bigint('version', { mode: 'number' }).notNull(),
});
