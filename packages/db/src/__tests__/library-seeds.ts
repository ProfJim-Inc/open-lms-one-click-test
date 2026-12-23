import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { LINK_ITEM } from './module-seeds.js';

type NewItem = typeof schema.libraryItems.$inferInsert;

/** An item in the library of an organisation: a link, unless the values say otherwise. */
export async function seedLibraryItem(
  db: Database,
  organisationId: string,
  values: Partial<NewItem> = {},
): Promise<string> {
  const [row] = await db
    .insert(schema.libraryItems)
    .values({ ...LINK_ITEM, organisationId, ...values })
    .returning();
  return row.id;
}
