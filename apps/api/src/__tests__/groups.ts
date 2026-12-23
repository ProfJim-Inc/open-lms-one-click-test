import request from 'supertest';
import { permissionsOf, type Role } from '@open-lms/contracts';
import { schema, type Database } from '@open-lms/db';
import { seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { type Principal } from '../auth/principal.js';
import { registerGroupRoutes } from '../routes/groups.js';
import { signedInAs, testApp } from './test-app.js';

let made = 0;

/** Someone signed in to the organisation, holding these roles over all of it. */
export function caller(organisationId: string, ...roles: Role[]): Principal {
  made += 1;
  return {
    id: crypto.randomUUID(),
    organisationId,
    email: `caller${made}@example.test`,
    displayName: `Caller ${made}`,
    roles,
    permissions: permissionsOf(roles),
  };
}

export function groupsApp(t: OpenTestDb, principal: Principal) {
  const db: Database = t.db;
  return testApp((api) => registerGroupRoutes(api, () => db), signedInAs(principal));
}

export const as = (t: OpenTestDb, principal: Principal) => request(groupsApp(t, principal).app);

type NewGroup = Partial<typeof schema.groups.$inferInsert>;

/** A group written straight to the table, as a sync would. */
export async function seedGroup(t: OpenTestDb, organisationId: string, overrides: NewGroup = {}) {
  const [group] = await t.db
    .insert(schema.groups)
    .values({ organisationId, name: `Group ${++made}`, ...overrides })
    .returning();
  return group.id;
}

export interface Writer {
  source: string;
  sourceId: string;
}

/** A membership written straight to the table, by hand unless a writer is given. */
export async function hold(
  t: OpenTestDb,
  member: { organisationId: string; groupId: string; userId: string },
  writer?: Writer,
): Promise<void> {
  await t.db.insert(schema.groupMembers).values({ ...member, ...writer });
}

export const deactivated = (t: OpenTestDb, organisationId: string) =>
  seedPerson(t.db, organisationId, { status: 'deactivated', deactivatedAt: new Date() });

// The API does not depend on the query builder, so tests read whole (small) tables and pick.
export async function membershipsOf(t: OpenTestDb, groupId: string) {
  const rows = await t.db.select().from(schema.groupMembers);
  return rows
    .filter((row) => row.groupId === groupId)
    .map((row) => `${row.userId} ${row.source}`)
    .sort();
}

export async function groupRow(t: OpenTestDb, id: string) {
  const rows = await t.db.select().from(schema.groups);
  return rows.find((row) => row.id === id);
}

/** An error body without the id of the request, to compare two answers. */
export const errorOf = (res: { body: { error?: Record<string, unknown> } }) => {
  const { requestId: _requestId, ...rest } = res.body.error ?? {};
  return rest;
};

/** Plain SQL on the test database, for what the query builder is not asked to do here. */
export async function runSql(t: OpenTestDb, statements: string): Promise<void> {
  const { $client } = t.db as unknown as { $client: { exec: (sql: string) => Promise<unknown> } };
  await $client.exec(statements);
}
