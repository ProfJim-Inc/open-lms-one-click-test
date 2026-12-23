import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  foreignKey,
  index,
  json,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { cmi5Registrations } from './cmi5.js';
import { users } from './people.js';

const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => 'bytea',
});

/** The xAPI statements of a registration, from its content and from the LMS. Never changed. */
export const xapiStatements = pgTable(
  'xapi_statements',
  {
    organisationId: uuid('organisation_id').notNull(),
    id: uuid('id').notNull(),
    registrationId: uuid('registration_id').notNull(),
    // `json` keeps the statement as it was sent, and takes characters that `jsonb` refuses.
    statement: json('statement').$type<unknown>().notNull(),
    storedAt: timestamp('stored_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.organisationId, t.id] }),
    index('xapi_statements_registration').on(t.registrationId, t.storedAt),
    foreignKey({
      name: 'xapi_statements_registration_organisation_fk',
      columns: [t.registrationId, t.organisationId],
      foreignColumns: [cmi5Registrations.id, cmi5Registrations.organisationId],
    }).onDelete('cascade'),
  ],
);

/** What content keeps: about one registration (the State API), or about the person (Agent Profile). */
export const xapiDocuments = pgTable(
  'xapi_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Null for an Agent Profile document. */
    registrationId: uuid('registration_id').references(() => cmi5Registrations.id, {
      onDelete: 'cascade',
    }),
    /** The `stateId` or `profileId`. */
    documentId: text('document_id').notNull(),
    content: bytea('content').notNull(),
    contentType: text('content_type').notNull(),
    etag: text('etag').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('xapi_documents_owner_document_unique')
      .on(t.userId, t.registrationId, t.documentId)
      .nullsNotDistinct(),
    index('xapi_documents_registration').on(t.registrationId),
    check('xapi_documents_id_length', sql`char_length(${t.documentId}) between 1 and 255`),
  ],
);
