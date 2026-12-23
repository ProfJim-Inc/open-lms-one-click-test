import { and, eq, inArray, isNull } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type ItemContentValues } from './values.js';

const { libraryItems } = schema;

/** An item as an author sends it. Without `content` it keeps what it has. */
export interface SentItem {
  id?: string;
  title: string;
  description: string | null;
  content?: ItemContentValues;
}

/** A new item that is a copy of one in the library. What is left out is copied too. */
export interface SentCopy {
  libraryItemId: string;
  title?: string;
  description?: string | null;
}

export interface SentModule {
  id?: string;
  title: string;
  items: (SentItem | SentCopy)[];
}

/** An item with what was copied into it, and where from. */
export interface CopiedItem extends SentItem {
  libraryItemId?: string;
}

export interface CopiedModule extends Omit<SentModule, 'items'> {
  items: CopiedItem[];
}

/** Which item was sent with an id the library does not offer, both counted from 0. */
export interface NotOffered {
  module: number;
  item: number;
}

type LibraryRow = typeof libraryItems.$inferSelect;

const isCopy = (item: SentItem | SentCopy): item is SentCopy => 'libraryItemId' in item;

const contentOf = (row: LibraryRow): ItemContentValues => ({
  kind: row.kind,
  contentUrl: row.contentUrl,
  completionRule: row.completionRule,
  completionPercent: row.completionPercent,
  durationSeconds: row.durationSeconds,
  launchTargetId: row.launchTargetId,
});

const copyOf = (row: LibraryRow, { title, description }: SentCopy): CopiedItem => ({
  title: title ?? row.title,
  description: description === undefined ? row.description : description,
  content: contentOf(row),
  libraryItemId: row.id,
});

async function offered(tx: Transaction, organisationId: string, ids: string[]) {
  const rows = await tx
    .select()
    .from(libraryItems)
    .where(
      and(
        eq(libraryItems.organisationId, organisationId),
        inArray(libraryItems.id, ids),
        isNull(libraryItems.archivedAt),
      ),
    );
  return new Map(rows.map((row) => [row.id, row]));
}

/** Copies in what comes from the library, all of it from one look at the library. */
export async function copiedIn(
  tx: Transaction,
  organisationId: string,
  sent: readonly SentModule[],
): Promise<CopiedModule[] | NotOffered> {
  const ids = sent.flatMap(({ items }) => items.filter(isCopy).map((item) => item.libraryItemId));
  const library =
    ids.length > 0
      ? await offered(tx, organisationId, [...new Set(ids)])
      : new Map<string, LibraryRow>();
  const modules: CopiedModule[] = [];
  for (const [module, { items: held, ...rest }] of sent.entries()) {
    const items: CopiedItem[] = [];
    for (const [item, each] of held.entries()) {
      if (!isCopy(each)) {
        items.push(each);
        continue;
      }
      const row = library.get(each.libraryItemId);
      if (!row) {
        return { module, item };
      }
      items.push(copyOf(row, each));
    }
    modules.push({ ...rest, items });
  }
  return modules;
}
