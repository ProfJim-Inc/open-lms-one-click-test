import { and, asc, eq, ilike, sql, type SQL } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { type GroupFilter, type GroupPage, type GroupRecord } from './types.js';

const { groupMembers, groups, groupSortName } = schema;

/**
 * Counted when read, not stored: there is no number to drift when adds and removes run at once,
 * or when a sync writes the table itself. One range of the primary key, each person once.
 */
export const memberCountOf = (groupId: SQL): SQL<number> =>
  sql<number>`(select count(distinct ${groupMembers.userId})::int from ${groupMembers} where ${groupMembers.groupId} = ${groupId})`;

// Wrapped, so the query builder keeps the table name: a bare "id" inside the count would be
// whichever id column is nearest.
export const ownId = sql`${groups.id}`;

export const groupColumns = {
  id: groups.id,
  name: groups.name,
  description: groups.description,
  source: groups.source,
  createdAt: groups.createdAt,
  updatedAt: groups.updatedAt,
};

export const inOrganisation = (organisationId: string, id: string): SQL | undefined =>
  and(eq(groups.id, id), eq(groups.organisationId, organisationId));

export async function findGroup(
  db: Database,
  organisationId: string,
  id: string,
): Promise<GroupRecord | undefined> {
  const [group] = await db
    .select({ ...groupColumns, memberCount: memberCountOf(ownId) })
    .from(groups)
    .where(inOrganisation(organisationId, id));
  return group;
}

/** The group's source, or nothing when the organisation has no such group. */
export async function sourceOfGroup(
  db: Database,
  organisationId: string,
  id: string,
): Promise<string | undefined> {
  const [group] = await db
    .select({ source: groups.source })
    .from(groups)
    .where(inOrganisation(organisationId, id));
  return group?.source;
}

// What a person types is looked for as it is: % and _ are not wildcards.
export const containing = (term: string): string => `%${term.replace(/[\\%_]/g, String.raw`\$&`)}%`;

/** The comparison that starts a page after a position; the sort key is the database's own. */
export const afterPosition = (sortName: SQL, id: SQL, after: GroupFilter['after']): SQL[] =>
  after ? [sql`(${sortName}, ${id}) > (${after.sortName}, ${after.id}::uuid)`] : [];

// The organisation always comes from the caller. A position only says where in it to start.
function matching(organisationId: string, filter: GroupFilter): SQL | undefined {
  return and(
    eq(groups.organisationId, organisationId),
    filter.search === undefined ? undefined : ilike(groups.name, containing(filter.search)),
    ...afterPosition(groupSortName, sql`${groups.id}`, filter.after),
  );
}

export async function listGroups(
  db: Database,
  organisationId: string,
  filter: GroupFilter,
): Promise<GroupPage> {
  // One row more than the page: it says whether another page follows.
  const page = db
    .select({ ...groupColumns, sortName: groupSortName.as('sort_name') })
    .from(groups)
    .where(matching(organisationId, filter))
    .orderBy(asc(groupSortName), asc(groups.id))
    .limit(filter.limit + 1)
    .as('page');
  // Counted after the limit, so only the groups on the page are counted.
  const rows = await db
    .select({
      id: page.id,
      name: page.name,
      description: page.description,
      source: page.source,
      createdAt: page.createdAt,
      updatedAt: page.updatedAt,
      sortName: page.sortName,
      memberCount: memberCountOf(sql`${page.id}`),
    })
    .from(page)
    .orderBy(asc(page.sortName), asc(page.id));
  const shown = rows.slice(0, filter.limit);
  const last = shown.at(-1);
  return {
    groups: shown.map(({ sortName: _sortName, ...group }) => group),
    next: last && rows.length > filter.limit ? { sortName: last.sortName, id: last.id } : null,
  };
}
