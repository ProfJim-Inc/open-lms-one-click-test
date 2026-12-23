import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';
import { users } from './people.js';
import { jobRoles, skills } from './skills.js';

/**
 * The one profile per learner that coaches, roleplays and tests read. Team comes from
 * `org_unit_members`, and gaps and weaknesses are worked out from targets when read.
 */
export const learnerProfiles = pgTable(
  'learner_profiles',
  {
    userId: uuid('user_id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    jobRoleId: uuid('job_role_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    foreignKey({
      name: 'learner_profiles_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    // No action, not restrict: deleting an organisation removes job roles and profiles together.
    foreignKey({
      name: 'learner_profiles_job_role_organisation_fk',
      columns: [t.jobRoleId, t.organisationId],
      foreignColumns: [jobRoles.id, jobRoles.organisationId],
    }),
    index('learner_profiles_job_role').on(t.jobRoleId),
  ],
);

/** A learner's current level in one skill, and which kind of activity last set it. */
export const learnerSkillLevels = pgTable(
  'learner_skill_levels',
  {
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull(),
    skillId: uuid('skill_id').notNull(),
    level: smallint('level').notNull(),
    source: text('source', { enum: ['assessment', 'coach', 'roleplay', 'manual'] }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ name: 'learner_skill_levels_pk', columns: [t.userId, t.skillId] }),
    foreignKey({
      name: 'learner_skill_levels_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'learner_skill_levels_skill_organisation_fk',
      columns: [t.skillId, t.organisationId],
      foreignColumns: [skills.id, skills.organisationId],
    }).onDelete('cascade'),
    index('learner_skill_levels_skill').on(t.skillId),
    check('learner_skill_levels_level_range', sql`${t.level} between 1 and 5`),
    check(
      'learner_skill_levels_source_known',
      sql`${t.source} in ('assessment', 'coach', 'roleplay', 'manual')`,
    ),
  ],
);
