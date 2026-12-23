import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  jsonb,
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

/** The learner fields a tool may be sent. Anything else about a person is never sent. */
export const LTI_FIELDS = ['name', 'email', 'roles'] as const;
export type LtiField = (typeof LTI_FIELDS)[number];

const isWebAddress = (column: string) => sql.raw(`"${column}" ~ '^https?://[^\\s]+$'`);

// A CHECK cannot run a subquery, so "no repeats" is spelled out once per field.
const eachFieldOnce = sql.raw(
  LTI_FIELDS.map((f) => `cardinality(array_positions("allowed_fields", '${f}')) <= 1`).join(
    ' and ',
  ),
);

/** An outside tool a course can launch with LTI 1.3. Removed tools keep their row for grades. */
export const ltiTools = pgTable(
  'lti_tools',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Made by the platform, as LTI 1.3 has it; one issuer serves every organisation. */
    clientId: uuid('client_id').notNull().defaultRandom(),
    deploymentId: uuid('deployment_id').notNull().defaultRandom(),
    loginUrl: text('login_url').notNull(),
    redirectUris: text('redirect_uris').array().notNull(),
    jwksUrl: text('jwks_url'),
    /** Public fields only: the reader drops anything else before it is stored. */
    publicJwk: jsonb('public_jwk').$type<Record<string, string>>(),
    targetLinkUri: text('target_link_uri').notNull(),
    custom: jsonb('custom').$type<Record<string, string>>().notNull().default({}),
    allowedFields: text('allowed_fields', { enum: LTI_FIELDS }).array().notNull().default([]),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('lti_tools_id_organisation_id_unique').on(t.id, t.organisationId),
    uniqueIndex('lti_tools_client_id').on(t.clientId),
    index('lti_tools_org_name').on(t.organisationId, sql`lower(${t.name})`, t.id),
    check('lti_tools_name_length', sql`char_length(${t.name}) between 1 and 200`),
    check('lti_tools_login_url', isWebAddress('login_url')),
    check('lti_tools_target_link_uri', isWebAddress('target_link_uri')),
    check('lti_tools_jwks_url', isWebAddress('jwks_url')),
    check(
      'lti_tools_redirect_uris',
      sql`cardinality(${t.redirectUris}) between 1 and 10 and array_position(${t.redirectUris}, null) is null`,
    ),
    check('lti_tools_one_key_source', sql`(${t.jwksUrl} is null) <> (${t.publicJwk} is null)`),
    check(
      'lti_tools_allowed_fields',
      sql`${t.allowedFields} <@ array['name', 'email', 'roles']::text[] and ${eachFieldOnce}`,
    ),
    check('lti_tools_custom_object', sql`jsonb_typeof(${t.custom}) = 'object'`),
  ],
);

/**
 * The platform's signing keys, for every organisation of the install. A key signs from
 * `signs_from` until `signs_until` and is published until `published_until`.
 */
export const ltiPlatformKeys = pgTable(
  'lti_platform_keys',
  {
    kid: uuid('kid').primaryKey().defaultRandom(),
    publicJwk: jsonb('public_jwk').$type<Record<string, string>>().notNull(),
    /** AES-256-GCM under the install's key-encryption key; never in clear. */
    sealedPrivateKey: text('sealed_private_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    signsFrom: timestamp('signs_from', { withTimezone: true }).notNull().defaultNow(),
    signsUntil: timestamp('signs_until', { withTimezone: true }),
    publishedUntil: timestamp('published_until', { withTimezone: true }),
  },
  (t) => [
    // One key at a time has no end date, so two pods making the first key cannot both win.
    uniqueIndex('lti_platform_keys_one_current')
      .on(sql`(true)`)
      .where(sql`${t.signsUntil} is null`),
    check('lti_platform_keys_sealed', sql`${t.sealedPrivateKey} ~ '^v1\\.'`),
    check(
      'lti_platform_keys_order',
      sql`${t.signsUntil} is null or (${t.signsUntil} >= ${t.signsFrom}
        and ${t.publishedUntil} is not null and ${t.publishedUntil} >= ${t.signsUntil})`,
    ),
  ],
);

/** A person's id for one tool: random, so tools cannot match people between them. */
export const ltiSubjects = pgTable(
  'lti_subjects',
  {
    toolId: uuid('tool_id').notNull(),
    userId: uuid('user_id').notNull(),
    organisationId: uuid('organisation_id').notNull(),
    subject: uuid('subject').notNull().defaultRandom(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'lti_subjects_pk', columns: [t.toolId, t.userId] }),
    uniqueIndex('lti_subjects_tool_subject').on(t.toolId, t.subject),
    index('lti_subjects_user').on(t.userId),
    foreignKey({
      name: 'lti_subjects_tool_fk',
      columns: [t.toolId, t.organisationId],
      foreignColumns: [ltiTools.id, ltiTools.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'lti_subjects_user_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
  ],
);
