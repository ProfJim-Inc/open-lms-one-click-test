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
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';

/** The organisation's skills vocabulary: what questions are tagged with and learners are levelled on. */
export const skills = pgTable(
  'skills',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('skills_id_organisation_id_unique').on(t.id, t.organisationId),
    uniqueIndex('skills_org_lower_name').on(t.organisationId, sql`lower(${t.name})`),
  ],
);

/** A job someone does, such as Account Executive. Access roles live in `role_assignments`. */
export const jobRoles = pgTable(
  'job_roles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Who created the job role and its id there, so an HR sync finds the role it made. */
    source: text('source').notNull().default('manual'),
    sourceId: text('source_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('job_roles_id_organisation_id_unique').on(t.id, t.organisationId),
    uniqueIndex('job_roles_org_lower_name').on(t.organisationId, sql`lower(${t.name})`),
    uniqueIndex('job_roles_org_source_source_id').on(t.organisationId, t.source, t.sourceId),
  ],
);

/** The level a job role should reach in a skill. A learner's gap is this minus their level. */
export const roleSkillTargets = pgTable(
  'role_skill_targets',
  {
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    jobRoleId: uuid('job_role_id').notNull(),
    skillId: uuid('skill_id').notNull(),
    targetLevel: smallint('target_level').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ name: 'role_skill_targets_pk', columns: [t.jobRoleId, t.skillId] }),
    // No action, not restrict: deleting an organisation removes job roles and their targets together.
    foreignKey({
      name: 'role_skill_targets_job_role_organisation_fk',
      columns: [t.jobRoleId, t.organisationId],
      foreignColumns: [jobRoles.id, jobRoles.organisationId],
    }),
    foreignKey({
      name: 'role_skill_targets_skill_organisation_fk',
      columns: [t.skillId, t.organisationId],
      foreignColumns: [skills.id, skills.organisationId],
    }).onDelete('cascade'),
    index('role_skill_targets_skill').on(t.skillId),
    check('role_skill_targets_target_level_range', sql`${t.targetLevel} between 1 and 5`),
  ],
);
