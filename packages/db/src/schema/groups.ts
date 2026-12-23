import { sql } from 'drizzle-orm';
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

/** A named set of people, apart from the organisation tree: a person can be in any number. */
export const groups = pgTable(
  'groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    /** Who created the group (`manual`, a sync, a rule) and its id there. */
    source: text('source').notNull().default('manual'),
    sourceId: text('source_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    // Target for composite keys that pin a row to the group's organisation.
    unique('groups_id_organisation_id_unique').on(t.id, t.organisationId),
    // One name per organisation whoever made the group; also the order of the list.
    uniqueIndex('groups_org_name').on(t.organisationId, sql`lower(${t.name})`),
    uniqueIndex('groups_org_source_source_id').on(t.organisationId, t.source, t.sourceId),
    check('groups_name_length', sql`char_length(${t.name}) between 1 and 200`),
    check('groups_name_trimmed', sql`${t.name} !~ '^\\s' and ${t.name} !~ '\\s$'`),
    check('groups_description_length', sql`char_length(${t.description}) <= 2000`),
  ],
);

// Must stay the expression of `groups_org_name`, or the list stops reading in index order.
export const groupSortName = sql<string>`lower(${groups.name})`;

export const groupMembers = pgTable(
  'group_members',
  {
    groupId: uuid('group_id').notNull(),
    userId: uuid('user_id').notNull(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    /** Who wrote the row (`manual`, a rule, a sync); each writer removes only its own. */
    source: text('source').notNull().default('manual'),
    /** Which rule or mapping of that source. Empty for `manual`; not null, as it is in the key. */
    sourceId: text('source_id').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // One row per writer: a person is a member while any row is left.
    primaryKey({
      name: 'group_members_pk',
      columns: [t.groupId, t.userId, t.source, t.sourceId],
    }),
    foreignKey({
      name: 'group_members_group_organisation_fk',
      columns: [t.groupId, t.organisationId],
      foreignColumns: [groups.id, groups.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'group_members_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    index('group_members_user').on(t.userId, t.groupId),
    check(
      'group_members_manual_has_no_source_id',
      sql`${t.source} <> 'manual' or ${t.sourceId} = ''`,
    ),
  ],
);
