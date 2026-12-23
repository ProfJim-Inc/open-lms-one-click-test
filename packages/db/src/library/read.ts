import {
  and,
  desc,
  eq,
  getTableColumns,
  ilike,
  inArray,
  isNotNull,
  isNull,
  sql,
} from 'drizzle-orm';
import { likePattern, toPage, type Page } from '../courses/paging.js';
import { timeText } from '../courses/raw.js';
import { libraryItems } from '../schema.js';
import { type Database } from '../sign-in.js';
import { type LibraryItemRecord, type LibraryKindName } from './types.js';

/** The last item of a page. `at` is when it was added, as text, to the microsecond. */
export interface LibraryListKey {
  at: string;
  id: string;
}

export interface LibraryFilter {
  organisationId: string;
  search?: string;
  /** Only items of these kinds. Without it, of any. */
  kinds?: readonly LibraryKindName[];
  /** True lists what was put away, false what is offered. */
  archived: boolean;
  after?: LibraryListKey;
  limit: number;
}

// By hand: Drizzle leaves the table out of a name when it selects from one table, and `id` would
// then be the course item's.
const usedInCourses = sql<number>`(
  select count(distinct used.course_id)::int from course_items used
  where used.library_item_id = library_items.id and used.removed_at is null)`;

const record = { ...getTableColumns(libraryItems), usedInCourses };

export const inLibrary = (organisationId: string, id: string) =>
  and(eq(libraryItems.id, id), eq(libraryItems.organisationId, organisationId));

export async function findLibraryItem(
  db: Database,
  organisationId: string,
  id: string,
): Promise<LibraryItemRecord | undefined> {
  const [item] = await db.select(record).from(libraryItems).where(inLibrary(organisationId, id));
  return item;
}

export interface LibraryPage extends Page<LibraryItemRecord, LibraryListKey> {
  /** How many fit the filter, over all pages. */
  total: number;
}

/** Newest first, searched by title. */
export async function listLibraryItems(db: Database, filter: LibraryFilter): Promise<LibraryPage> {
  const { after } = filter;
  const fits = and(
    eq(libraryItems.organisationId, filter.organisationId),
    filter.archived ? isNotNull(libraryItems.archivedAt) : isNull(libraryItems.archivedAt),
    filter.search ? ilike(libraryItems.title, likePattern(filter.search)) : undefined,
    filter.kinds ? inArray(libraryItems.kind, [...filter.kinds]) : undefined,
  );
  const further = after
    ? sql`(${libraryItems.createdAt}, ${libraryItems.id}) < (${after.at}::timestamptz, ${after.id}::uuid)`
    : undefined;
  const total = await db.$count(libraryItems, fits);
  const rows = await db
    .select({ item: record, at: timeText(sql`${libraryItems.createdAt}`) })
    .from(libraryItems)
    .where(and(fits, further))
    .orderBy(desc(libraryItems.createdAt), desc(libraryItems.id))
    .limit(filter.limit + 1);
  const page = toPage(rows, filter.limit, (row) => ({ at: row.at, id: row.item.id }));
  return { items: page.items.map((row) => row.item), next: page.next, total };
}
