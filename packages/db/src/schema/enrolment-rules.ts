import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { courses } from './courses.js';
import { groups } from './groups.js';
import { orgUnits } from './org-units.js';
import { organisations } from './organisations.js';

export const ENROLMENT_RULE_KINDS = ['group', 'unit', 'organisation'] as const;

/** Who a rule covers is never stored: triggers read it from the membership tables each time. */
export const enrolmentRules = pgTable(
  'enrolment_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id').notNull(),
    kind: text('kind', { enum: ENROLMENT_RULE_KINDS }).notNull(),
    groupId: uuid('group_id'),
    orgUnitId: uuid('org_unit_id'),
    /** For a unit rule: also the people of every unit below it. */
    includeDescendants: boolean('include_descendants').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // A course can only be deleted while nobody was ever enrolled, so its rules enrol no one.
    foreignKey({
      name: 'enrolment_rules_course_organisation_fk',
      columns: [t.courseId, t.organisationId],
      foreignColumns: [courses.id, courses.organisationId],
    }).onDelete('cascade'),
    // No cascade: a group can be deleted with people in it, and they would lose the course unseen.
    foreignKey({
      name: 'enrolment_rules_group_organisation_fk',
      columns: [t.groupId, t.organisationId],
      foreignColumns: [groups.id, groups.organisationId],
    }),
    foreignKey({
      name: 'enrolment_rules_unit_organisation_fk',
      columns: [t.orgUnitId, t.organisationId],
      foreignColumns: [orgUnits.id, orgUnits.organisationId],
    }).onDelete('cascade'),
    // With and without the units below are two rules, so one can be added before the other goes.
    unique('enrolment_rules_one_per_target')
      .on(t.courseId, t.kind, t.groupId, t.orgUnitId, t.includeDescendants)
      .nullsNotDistinct(),
    index('enrolment_rules_course_created').on(t.courseId, t.createdAt, t.id),
    index('enrolment_rules_group').on(t.groupId),
    index('enrolment_rules_org_unit').on(t.orgUnitId),
    index('enrolment_rules_org_kind').on(t.organisationId, t.kind),
    check('enrolment_rules_kind_known', sql`${t.kind} in ('group', 'unit', 'organisation')`),
    check(
      'enrolment_rules_target_fits_kind',
      sql`(${t.kind} = 'group') = (${t.groupId} is not null) and (${t.kind} = 'unit') = (${t.orgUnitId} is not null)`,
    ),
    check(
      'enrolment_rules_descendants_only_of_unit',
      sql`${t.kind} = 'unit' or not ${t.includeDescendants}`,
    ),
  ],
);

/** One row per organisation, written first by every apply, so that they run one after the other. */
export const enrolmentRuleVersions = pgTable('enrolment_rule_versions', {
  organisationId: uuid('organisation_id')
    .primaryKey()
    .references(() => organisations.id, { onDelete: 'cascade' }),
  version: bigint('version', { mode: 'number' }).notNull(),
});
