import { and, count, eq, isNull, sql, type SQL } from 'drizzle-orm';
import { users, type ScimName } from '../schema.js';
import { type Database } from '../sign-in.js';

export interface ScimAttributes {
  userName: string;
  email: string;
  displayName: string | null;
  name: ScimName | null;
  externalId: string | null;
  active: boolean;
}

export interface ScimPerson extends ScimAttributes {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

// users.externalId is the OIDC subject and never a directory identifier.
export function asScimPerson(row: typeof users.$inferSelect): ScimPerson {
  return {
    id: row.id,
    userName: row.scimUserName ?? row.email,
    email: row.email,
    displayName: row.displayName,
    name: row.scimName,
    externalId: row.source === 'scim' ? row.sourceId : null,
    active: row.status !== 'deactivated',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export const login = sql<string>`lower(coalesce(${users.scimUserName}, ${users.email}))`;

const visible = (org: string) => and(eq(users.organisationId, org), isNull(users.scimDeletedAt));

export async function findScimPerson(db: Database, org: string, id: string) {
  const [row] = await db
    .select()
    .from(users)
    .where(and(visible(org), eq(users.id, id)));
  return row && asScimPerson(row);
}

export interface ScimPeopleFilter {
  attribute: 'userName' | 'email' | 'externalId';
  value: string;
}

function matching(filter: ScimPeopleFilter): SQL | undefined {
  const { attribute, value } = filter;
  switch (attribute) {
    case 'userName':
      return eq(login, sql`lower(${value})`);
    case 'email':
      return eq(users.email, sql`lower(${value})`);
    case 'externalId':
      return and(eq(users.source, 'scim'), eq(users.sourceId, value));
  }
}

export async function listScimPeople(
  db: Database,
  org: string,
  query: { startIndex: number; count: number; filter?: ScimPeopleFilter },
) {
  const where = and(visible(org), query.filter && matching(query.filter));
  const [{ totalResults }] = await db.select({ totalResults: count() }).from(users).where(where);
  const rows = await db
    .select()
    .from(users)
    .where(where)
    .orderBy(login, users.id)
    .offset(query.startIndex - 1)
    .limit(query.count);
  return { totalResults, resources: rows.map(asScimPerson) };
}
