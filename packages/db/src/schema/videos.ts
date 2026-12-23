import { sql } from 'drizzle-orm';
import { check, foreignKey, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { attempts } from './attempts.js';
import { videos } from './courses.js';
import { organisations } from './organisations.js';

/** A learner's right to load one file for a while. Only a hash of the token is kept. */
export const videoPlaybackGrants = pgTable(
  'video_playback_grants',
  {
    tokenHash: text('token_hash').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    attemptId: uuid('attempt_id').notNull(),
    videoId: uuid('video_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('video_playback_grants_expires').on(t.expiresAt),
    foreignKey({
      name: 'video_playback_grants_attempt_fk',
      columns: [t.attemptId, t.organisationId],
      foreignColumns: [attempts.id, attempts.organisationId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'video_playback_grants_video_fk',
      columns: [t.videoId, t.organisationId],
      foreignColumns: [videos.id, videos.organisationId],
    }).onDelete('cascade'),
    check('video_playback_grants_hash_hex', sql`${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
  ],
);
