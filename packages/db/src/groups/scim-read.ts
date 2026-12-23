import { and, count, eq, sql } from 'drizzle-orm';
import { groupMembers, groups, groupSortName } from '../schema.js';
import { type Database } from '../sign-in.js';
import { inOrganisation, ownId } from './read.js';

export interface ScimGroup {
  id: string;
  name: string;
  sourceId: string | null;
  createdAt: Date;
  updatedAt: Date;
  memberIds: string[];
}

// An IdP sees each member once, including people held by hand or by a rule. A connector's
// own source id is private to it. A withdrawn SCIM user no longer has a resource to link to.
const columns = {
  id: groups.id,
  name: groups.name,
  sourceId: sql<string | null>`case when ${groups.source} = 'scim' then ${groups.sourceId} end`,
  createdAt: groups.createdAt,
  updatedAt: groups.updatedAt,
  memberIds: sql<string[]>`array(select distinct m.user_id from group_members m
          join users u on m.user_id = u.id
          where m.group_id = ${ownId} and u.scim_deleted_at is null order by m.user_id)`,
};

export async function findScimGroup(
  db: Database,
  organisationId: string,
  id: string,
): Promise<ScimGroup | undefined> {
  const [group] = await db.select(columns).from(groups).where(inOrganisation(organisationId, id));
  return group;
}

interface GroupQuery {
  name?: string;
  startIndex: number;
  count: number;
}

export async function listScimGroups(db: Database, organisationId: string, query: GroupQuery) {
  const where = and(
    eq(groups.organisationId, organisationId),
    query.name === undefined ? undefined : eq(groupSortName, sql`lower(${query.name})`),
  );
  const [{ totalResults }] = await db.select({ totalResults: count() }).from(groups).where(where);
  const resources = await db
    .select(columns)
    .from(groups)
    .where(where)
    .orderBy(groupSortName, groups.id)
    .offset(query.startIndex - 1)
    .limit(query.count);
  return { resources, totalResults };
}

export async function scimHolds(db: Database, organisationId: string, id: string) {
  const rows = await db
    .select({ id: groupMembers.userId })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.organisationId, organisationId),
        eq(groupMembers.groupId, id),
        eq(groupMembers.source, 'scim'),
        eq(groupMembers.sourceId, ''),
      ),
    );
  return rows.map((row) => row.id);
}
