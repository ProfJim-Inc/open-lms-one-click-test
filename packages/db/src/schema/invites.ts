import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';
import { users } from './people.js';

export const INVITE_MAIL_OUTCOMES = ['sent', 'not_configured', 'failed'] as const;

const moment = (name: string) => timestamp(name, { withTimezone: true });

export const personInvites = pgTable(
  'person_invites',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull(),
    /** SHA-256 of the link's token, in hex. The token itself is never stored. */
    tokenHash: text('token_hash').notNull(),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: moment('created_at').notNull().defaultNow(),
    /** When the link the person holds now was made. Each resend moves it. */
    lastSentAt: moment('last_sent_at').notNull().defaultNow(),
    /** How many links were made for this invite. */
    sendCount: integer('send_count').notNull().default(1),
    expiresAt: moment('expires_at').notNull(),
    cancelledAt: moment('cancelled_at'),
    /** When the person first signed in while this invite still opened. */
    acceptedAt: moment('accepted_at'),
    /** Empty between making a link and hearing back from the mail server. */
    lastMailOutcome: text('last_mail_outcome', { enum: INVITE_MAIL_OUTCOMES }),
  },
  (t) => [
    foreignKey({
      name: 'person_invites_user_organisation_fk',
      columns: [t.userId, t.organisationId],
      foreignColumns: [users.id, users.organisationId],
    }).onDelete('cascade'),
    uniqueIndex('person_invites_token_hash').on(t.tokenHash),
    // An expired invite still counts: a resend gives it a new link instead of a second row. An
    // accepted one does not: it is over, and whoever is set back to waiting can be invited anew.
    uniqueIndex('person_invites_one_live_per_person')
      .on(t.userId)
      .where(sql`${t.cancelledAt} is null and ${t.acceptedAt} is null`),
    check('person_invites_token_is_a_hash', sql`${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check('person_invites_send_count_positive', sql`${t.sendCount} >= 1`),
    check(
      'person_invites_mail_outcome_known',
      sql`${t.lastMailOutcome} in ('sent', 'not_configured', 'failed')`,
    ),
  ],
);
