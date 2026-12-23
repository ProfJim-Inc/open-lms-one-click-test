import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { groups } from './groups.js';
import { learningPaths } from './learning-paths.js';
import { orgUnits } from './org-units.js';
import { organisations } from './organisations.js';
import { users } from './people.js';

export const ASSIGNMENT_KINDS = ['person', 'group', 'unit', 'organisation'] as const;
/** The longest relative due date, in days. */
export const MAX_DUE_DAYS = 3650;

const targetChecks = (
  t: Record<'kind' | 'userId' | 'groupId' | 'orgUnitId' | 'includeDescendants', AnyPgColumn>,
) => [
  check(
    'learning_path_assignments_kind_known',
    sql`${t.kind} in ('person', 'group', 'unit', 'organisation')`,
  ),
  check(
    'learning_path_assignments_target_fits_kind',
    sql`(${t.kind} = 'person') = (${t.userId} is not null)
      and (${t.kind} = 'group') = (${t.groupId} is not null)
      and (${t.kind} = 'unit') = (${t.orgUnitId} is not null)`,
  ),
  check(
    'learning_path_assignments_descendants_only_of_unit',
    sql`${t.kind} = 'unit' or not ${t.includeDescendants}`,
  ),
];

const dueChecks = (t: Record<'dueAt' | 'dueDays', AnyPgColumn>) => [
  check('learning_path_assignments_one_due_kind', sql`${t.dueAt} is null or ${t.dueDays} is null`),
  check(
    'learning_path_assignments_due_days_range',
    sql`${t.dueDays} between 1 and ${sql.raw(String(MAX_DUE_DAYS))}`,
  ),
];

/** Who is given a path, and by when. Who that is now is never stored here: see the learners. */
export const learningPathAssignments = pgTable(
  'learning_path_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    pathId: uuid('path_id').notNull(),
    kind: text('kind', { enum: ASSIGNMENT_KINDS }).notNull(),
    userId: uuid('user_id'),
    groupId: uuid('group_id'),
    orgUnitId: uuid('org_unit_id'),
    includeDescendants: boolean('include_descendants').notNull().default(false),
    /** A fixed due date, the same for everyone. */
    dueAt: timestamp('due_at', { withTimezone: true }),
    /** Or this many days of 24 hours after this assignment began to cover each person. */
    dueDays: integer('due_days'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // No cascade from the path: a path that is still given to people cannot be deleted.
    foreignKey({
      name: 'learning_path_assignments_path_organisation_fk',
      columns: [t.pathId, t.organisationId],
      foreignColumns: [learningPaths.id, learningPaths.organisationId],
    }),
    foreignKey({
      name: 'learning_path_assignments_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    // No cascade, as with enrolment rules: deleting a group must not take a path from people unseen.
    foreignKey({
      name: 'learning_path_assignments_group_organisation_fk',
      columns: [t.groupId, t.organisationId],
      foreignColumns: [groups.id, groups.organisationId],
    }),
    foreignKey({
      name: 'learning_path_assignments_unit_organisation_fk',
      columns: [t.orgUnitId, t.organisationId],
      foreignColumns: [orgUnits.id, orgUnits.organisationId],
    }).onDelete('cascade'),
    unique('learning_path_assignments_one_per_target')
      .on(t.pathId, t.kind, t.userId, t.groupId, t.orgUnitId, t.includeDescendants)
      .nullsNotDistinct(),
    index('learning_path_assignments_path_created').on(t.pathId, t.createdAt, t.id),
    index('learning_path_assignments_user').on(t.userId),
    index('learning_path_assignments_group').on(t.groupId),
    index('learning_path_assignments_org_unit').on(t.orgUnitId),
    index('learning_path_assignments_org_kind').on(t.organisationId, t.kind),
    ...targetChecks(t),
    ...dueChecks(t),
  ],
);

/**
 * Since when each assignment covers each person, kept by the same triggers as the learners. Only
 * here for due dates: one in days counts from `since`, a fixed one counts if it is after `since`.
 */
export const learningPathCoverage = pgTable(
  'learning_path_coverage',
  {
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => learningPathAssignments.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    since: timestamp('since', { withTimezone: true }).notNull(),
    /** Set while the person has left what the assignment is for. */
    endedAt: timestamp('ended_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ name: 'learning_path_coverage_pk', columns: [t.assignmentId, t.userId] }),
    foreignKey({
      name: 'learning_path_coverage_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    index('learning_path_coverage_user').on(t.userId),
  ],
);

/**
 * The people a path is given to now, kept true by triggers in the transaction of every change to
 * assignments or membership. A row is never deleted while its person and path exist: losing the
 * path sets `removed_at`, getting it back clears it and keeps `assigned_at`.
 */
export const learningPathLearners = pgTable(
  'learning_path_learners',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    pathId: uuid('path_id').notNull(),
    userId: uuid('user_id').notNull(),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
    /** The earliest due date of the assignments that cover this person: see the coverage. */
    dueAt: timestamp('due_at', { withTimezone: true }),
    removedAt: timestamp('removed_at', { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: 'learning_path_learners_path_organisation_fk',
      columns: [t.pathId, t.organisationId],
      foreignColumns: [learningPaths.id, learningPaths.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'learning_path_learners_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    unique('learning_path_learners_path_user').on(t.pathId, t.userId),
    // Who is late, most overdue first; no due date sorts last.
    index('learning_path_learners_path_due')
      .on(t.pathId, t.dueAt, t.userId)
      .where(sql`${t.removedAt} is null`),
    index('learning_path_learners_user').on(t.userId),
  ],
);
