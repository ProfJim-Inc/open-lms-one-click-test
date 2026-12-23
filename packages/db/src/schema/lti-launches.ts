import { sql } from 'drizzle-orm';
import {
  check,
  doublePrecision,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { attempts } from './attempts.js';
import { courses } from './courses.js';
import { ltiTools } from './lti-tools.js';
import { organisations } from './organisations.js';
import { users } from './people.js';

const SHA256 = (column: string) => sql.raw(`"${column}" ~ '^[0-9a-f]{64}$'`);

const userKey = (name: string, userId: AnyPgColumn, org: AnyPgColumn) =>
  foreignKey({
    name,
    columns: [userId, org],
    foreignColumns: [users.id, users.organisationId],
  }).onDelete('cascade');

const attemptKey = (name: string, attemptId: AnyPgColumn, org: AnyPgColumn) =>
  foreignKey({
    name,
    columns: [attemptId, org],
    foreignColumns: [attempts.id, attempts.organisationId],
  }).onDelete('cascade');

const toolKey = (name: string, toolId: AnyPgColumn, org: AnyPgColumn) =>
  foreignKey({
    name,
    columns: [toolId, org],
    foreignColumns: [ltiTools.id, ltiTools.organisationId],
  }).onDelete('cascade');

/**
 * One launch of a tool, from the learner's click to the id_token. Each step is spent once:
 * `started_at` by the browser that opens it, `authenticated_at` by the tool's sign-in request.
 */
export const ltiLaunches = pgTable(
  'lti_launches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id').notNull(),
    toolId: uuid('tool_id').notNull(),
    userId: uuid('user_id').notNull(),
    courseId: uuid('course_id').notNull(),
    attemptId: uuid('attempt_id').notNull(),
    startHash: text('start_hash').notNull(),
    /** Set when the start is spent: the cookie that ties the sign-in step to that browser. */
    bindHash: text('bind_hash'),
    /** The address the tool was told at the start; the id_token must name the same one. */
    targetLinkUri: text('target_link_uri'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    authenticatedAt: timestamp('authenticated_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('lti_launches_expires').on(t.expiresAt),
    index('lti_launches_user').on(t.userId),
    index('lti_launches_course').on(t.courseId),
    index('lti_launches_attempt').on(t.attemptId),
    toolKey('lti_launches_tool_fk', t.toolId, t.organisationId),
    userKey('lti_launches_user_fk', t.userId, t.organisationId),
    foreignKey({
      name: 'lti_launches_course_fk',
      columns: [t.courseId, t.organisationId],
      foreignColumns: [courses.id, courses.organisationId],
    }).onDelete('cascade'),
    attemptKey('lti_launches_attempt_fk', t.attemptId, t.organisationId),
    check('lti_launches_start_hash', SHA256('start_hash')),
    check('lti_launches_bind_hash', SHA256('bind_hash')),
    check('lti_launches_steps', sql`${t.authenticatedAt} is null or ${t.startedAt} is not null`),
  ],
);

/** The column a tool posts scores to: one per tool and course. */
export const ltiLineItems = pgTable(
  'lti_line_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    toolId: uuid('tool_id').notNull(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    scoreMaximum: doublePrecision('score_maximum').notNull().default(100),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('lti_line_items_id_organisation_id_unique').on(t.id, t.organisationId),
    uniqueIndex('lti_line_items_tool_course').on(t.toolId, t.courseId),
    index('lti_line_items_course').on(t.courseId),
    toolKey('lti_line_items_tool_fk', t.toolId, t.organisationId),
    check('lti_line_items_maximum_positive', sql`${t.scoreMaximum} > 0`),
  ],
);

/** The latest score of one person on one line item, as the tool last sent it. */
export const ltiResults = pgTable(
  'lti_results',
  {
    lineItemId: uuid('line_item_id').notNull(),
    userId: uuid('user_id').notNull(),
    organisationId: uuid('organisation_id').notNull(),
    attemptId: uuid('attempt_id').notNull(),
    scoreGiven: doublePrecision('score_given'),
    scoreMaximum: doublePrecision('score_maximum'),
    comment: text('comment'),
    activityProgress: text('activity_progress').notNull(),
    gradingProgress: text('grading_progress').notNull(),
    /** The tool's own time for the score: a score older than the one kept is ignored. */
    scoredAt: timestamp('scored_at', { withTimezone: true, precision: 6 }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'lti_results_pk', columns: [t.lineItemId, t.userId] }),
    index('lti_results_user').on(t.userId),
    index('lti_results_attempt').on(t.attemptId),
    foreignKey({
      name: 'lti_results_line_item_fk',
      columns: [t.lineItemId, t.organisationId],
      foreignColumns: [ltiLineItems.id, ltiLineItems.organisationId],
    }).onDelete('cascade'),
    userKey('lti_results_user_fk', t.userId, t.organisationId),
    attemptKey('lti_results_attempt_fk', t.attemptId, t.organisationId),
    check('lti_results_comment_length', sql`char_length(${t.comment}) <= 4000`),
    check('lti_results_score_needs_maximum', sql`${t.scoreGiven} is null or ${t.scoreMaximum} > 0`),
  ],
);

/** Client assertions already used, kept until they expire, so none is accepted twice. */
export const ltiAssertions = pgTable(
  'lti_assertions',
  {
    toolId: uuid('tool_id')
      .notNull()
      .references(() => ltiTools.id, { onDelete: 'cascade' }),
    jti: text('jti').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ name: 'lti_assertions_pk', columns: [t.toolId, t.jti] }),
    index('lti_assertions_expires').on(t.expiresAt),
  ],
);

/** Access tokens for the grade service. Only a digest is kept, as with SCIM tokens. */
export const ltiAccessTokens = pgTable(
  'lti_access_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id').notNull(),
    toolId: uuid('tool_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    scopes: text('scopes').array().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('lti_access_tokens_hash').on(t.tokenHash),
    index('lti_access_tokens_expires').on(t.expiresAt),
    index('lti_access_tokens_tool_created').on(t.toolId, t.createdAt),
    toolKey('lti_access_tokens_tool_fk', t.toolId, t.organisationId),
    check('lti_access_tokens_sha256', SHA256('token_hash')),
  ],
);
