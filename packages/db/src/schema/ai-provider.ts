import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';
import { users } from './people.js';

// Same list as AI_PROVIDERS in @open-lms/contracts; the API's types keep them equal.
export const AI_KEY_PROVIDERS = ['openai', 'anthropic', 'google', 'azure_openai'] as const;

const PROVIDER_LIST = sql.raw(AI_KEY_PROVIDERS.map((name) => `'${name}'`).join(', '));

/** One organisation's key at one AI provider. Removing the key deletes the row. */
export const aiProviderKeys = pgTable(
  'ai_provider_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    provider: text('provider', { enum: AI_KEY_PROVIDERS }).notNull(),
    model: text('model').notNull(),
    /** The address of the Azure resource; null for the others, whose address is fixed. */
    endpoint: text('endpoint'),
    /** The provider's key, encrypted by the API. The database never holds what opens it. */
    sealedKey: text('sealed_key').notNull(),
    /** Which install key sealed it, so that key can be changed. */
    sealedWith: text('sealed_with').notNull(),
    lastFour: text('last_four').notNull(),
    inUse: boolean('in_use').notNull(),
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
    changedBy: uuid('changed_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    unique('ai_provider_keys_org_provider').on(t.organisationId, t.provider),
    uniqueIndex('ai_provider_keys_one_in_use')
      .on(t.organisationId)
      .where(sql`${t.inUse}`),
    check('ai_provider_keys_provider_known', sql`${t.provider} in (${PROVIDER_LIST})`),
    check('ai_provider_keys_last_four', sql`length(${t.lastFour}) = 4`),
    check(
      'ai_provider_keys_endpoint',
      sql`(${t.provider} = 'azure_openai') = (${t.endpoint} is not null)`,
    ),
  ],
);
