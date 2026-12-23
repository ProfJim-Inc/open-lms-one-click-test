import { sql } from 'drizzle-orm';
import { boolean, check, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { bytea, PICTURE_BYTES, PICTURE_CONTENT_TYPES } from './brand.js';
import { organisations } from './organisations.js';

/**
 * The coach an organisation's learners see, as its admins set it. No row, or a null in it, means
 * what the install has. The picture is kept here for the reason a brand picture is.
 */
export const aiCoaches = pgTable(
  'ai_coaches',
  {
    organisationId: uuid('organisation_id')
      .primaryKey()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    isOn: boolean('is_on').notNull().default(true),
    name: text('name'),
    url: text('url'),
    pictureVersion: uuid('picture_version'),
    pictureType: text('picture_type', { enum: PICTURE_CONTENT_TYPES }),
    pictureBytes: bytea('picture_bytes'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('ai_coaches_name_length', sql`char_length(${t.name}) between 1 and 60`),
    check('ai_coaches_url_is_https', sql`${t.url} like 'https://%' and length(${t.url}) <= 2048`),
    check(
      'ai_coaches_picture_whole',
      sql`num_nonnulls(${t.pictureVersion}, ${t.pictureType}, ${t.pictureBytes}) in (0, 3)`,
    ),
    check(
      'ai_coaches_picture_type_known',
      sql`${t.pictureType} in ('image/webp', 'image/jpeg', 'image/png')`,
    ),
    check(
      'ai_coaches_picture_size',
      sql`octet_length(${t.pictureBytes}) between 1 and ${sql.raw(String(PICTURE_BYTES))}`,
    ),
  ],
);
