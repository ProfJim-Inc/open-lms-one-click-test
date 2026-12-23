import { type Express } from 'express';
import request from 'supertest';
import { permissionsOf, type Role } from '@open-lms/contracts';
import { schema, type Database } from '@open-lms/db';
import { seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { type Principal } from '../auth/principal.js';
import { registerPeopleRoutes } from '../routes/people.js';
import { signedInAs, testApp } from './test-app.js';

let made = 0;

type Overrides = Parameters<typeof seedPerson>[2];

export function seedSignedIn(t: OpenTestDb, org: string, overrides: Overrides = {}) {
  return seedPerson(t.db, org, {
    externalId: `subject-${++made}-${crypto.randomUUID()}`,
    status: 'active',
    ...overrides,
  });
}

export async function giveRoleRow(
  t: OpenTestDb,
  org: string,
  userId: string,
  role: string,
  source = 'manual',
): Promise<void> {
  await t.db.insert(schema.roleAssignments).values({ organisationId: org, userId, role, source });
}

export async function seedPrincipal(t: OpenTestDb, org: string, ...roles: Role[]) {
  const displayName = `Caller ${++made}`;
  const email = `caller${made}@example.test`;
  const id = await seedSignedIn(t, org, { email, displayName });
  for (const role of roles) {
    await giveRoleRow(t, org, id, role);
  }
  const principal: Principal = {
    id,
    organisationId: org,
    email,
    displayName,
    roles,
    permissions: permissionsOf(roles),
  };
  return principal;
}

export function peopleApp(t: OpenTestDb, principal: Principal): Express {
  const db: Database = t.db;
  return testApp((api) => registerPeopleRoutes(api, () => db), signedInAs(principal)).app;
}

export const as = (t: OpenTestDb, principal: Principal) => request(peopleApp(t, principal));

// The API does not depend on the query builder, so tests read whole (small) tables and pick.
export async function personRow(t: OpenTestDb, id: string) {
  const rows = await t.db.select().from(schema.users);
  return rows.find((row) => row.id === id);
}

export async function roleRows(t: OpenTestDb, userId: string) {
  const rows = await t.db.select().from(schema.roleAssignments);
  return rows.filter((row) => row.userId === userId).map(({ role, source }) => ({ role, source }));
}

export const allAudit = (t: OpenTestDb) => t.db.select().from(schema.auditEvents);

export async function auditAbout(t: OpenTestDb, targetId: string) {
  const rows = await allAudit(t);
  return rows
    .filter((row) => row.targetId === targetId)
    .map(({ action, actorType, actorId, details, requestId }) => ({
      action,
      actorType,
      actorId,
      details,
      requestId,
    }));
}
