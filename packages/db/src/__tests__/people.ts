import { eq } from 'drizzle-orm';
import { type PeopleActor, type PeoplePolicy } from '../people/types.js';
import * as schema from '../schema.js';
import { seedPerson, type TestDb } from './test-db.js';

// The same ladder as the role list in contracts: an IT admin may do all an admin may, and more.
const ADMIN = ['people', 'roles', 'courses', 'read'];
const CAN: Record<string, string[]> = {
  it_admin: [...ADMIN, 'platform'],
  admin: ADMIN,
  author: ['courses'],
  manager: ['read'],
};
const can = (roles: string[]): string[] => roles.flatMap((role) => CAN[role] ?? []);
const within = (wanted: string[], held: string[]): boolean =>
  wanted.every((permission) => held.includes(permission));

export function policy(needs: 'people' | 'roles'): PeoplePolicy {
  return {
    mayAct: (actorRoles) => can(actorRoles).includes(needs),
    mayManage: (actorRoles, targetRoles) => within(can(targetRoles), can(actorRoles)),
    mayAssign: (actorRoles, role) => within(can([role]), can(actorRoles)),
    canManageRoles: (roles) => can(roles).includes('roles'),
    protectedRole: 'it_admin',
  };
}

let subjects = 0;

export function seedSignedIn(db: TestDb, organisationId: string, overrides = {}): Promise<string> {
  return seedPerson(db, organisationId, {
    externalId: `subject-${++subjects}-${crypto.randomUUID()}`,
    status: 'active',
    ...overrides,
  });
}

export async function giveRoleRow(
  db: TestDb,
  organisationId: string,
  userId: string,
  role: string,
  extra: { source?: string; orgUnitId?: string } = {},
): Promise<void> {
  await db.insert(schema.roleAssignments).values({ organisationId, userId, role, ...extra });
}

let requests = 0;

export async function seedActor(
  db: TestDb,
  organisationId: string,
  role: string,
): Promise<PeopleActor> {
  const id = await seedSignedIn(db, organisationId);
  await giveRoleRow(db, organisationId, id, role);
  return { id, organisationId, requestId: `request-${++requests}` };
}

export async function personRow(db: TestDb, id: string) {
  const [row] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  return row;
}

export const roleRows = (db: TestDb, userId: string) =>
  db
    .select({ role: schema.roleAssignments.role, source: schema.roleAssignments.source })
    .from(schema.roleAssignments)
    .where(eq(schema.roleAssignments.userId, userId));

export const auditAbout = (db: TestDb, targetId: string) =>
  db
    .select({
      action: schema.auditEvents.action,
      actorType: schema.auditEvents.actorType,
      actorId: schema.auditEvents.actorId,
      organisationId: schema.auditEvents.organisationId,
      details: schema.auditEvents.details,
      requestId: schema.auditEvents.requestId,
    })
    .from(schema.auditEvents)
    .where(eq(schema.auditEvents.targetId, targetId));
