import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type TestDb } from './test-db.js';

const { enrolmentRules, enrolments, groupMembers, orgUnitMembers, orgUnits, users } = schema;

export type RuleTargetValues =
  | { kind: 'group'; groupId: string }
  | { kind: 'unit'; orgUnitId: string; includeDescendants?: boolean }
  | { kind: 'organisation' };

/** A rule written straight to the table, as any writer could. */
export async function seedRule(
  db: TestDb,
  organisationId: string,
  courseId: string,
  target: RuleTargetValues,
): Promise<string> {
  const [rule] = await db
    .insert(enrolmentRules)
    .values({ organisationId, courseId, ...target })
    .returning();
  return rule.id;
}

export async function dropRule(db: TestDb, id: string): Promise<void> {
  await db.delete(enrolmentRules).where(eq(enrolmentRules.id, id));
}

/** The people who hold the course now, in id order. */
export async function standing(db: TestDb, courseId: string): Promise<string[]> {
  const rows = await db
    .select({ userId: enrolments.userId })
    .from(enrolments)
    .where(and(eq(enrolments.courseId, courseId), isNull(enrolments.removedAt)))
    .orderBy(asc(enrolments.userId));
  return rows.map((row) => row.userId);
}

export async function enrolmentOf(db: TestDb, userId: string, courseId: string) {
  const [row] = await db
    .select()
    .from(enrolments)
    .where(and(eq(enrolments.userId, userId), eq(enrolments.courseId, courseId)));
  return row;
}

interface Place {
  organisationId: string;
  userId: string;
}

export async function joinGroup(
  db: TestDb,
  { organisationId, userId }: Place,
  groupId: string,
  source = 'manual',
): Promise<void> {
  await db.insert(groupMembers).values({ organisationId, groupId, userId, source });
}

export async function leaveGroup(db: TestDb, userId: string, groupId: string, source?: string) {
  await db
    .delete(groupMembers)
    .where(
      and(
        eq(groupMembers.userId, userId),
        eq(groupMembers.groupId, groupId),
        source === undefined ? undefined : eq(groupMembers.source, source),
      ),
    );
}

export async function joinUnit(
  db: TestDb,
  { organisationId, userId }: Place,
  orgUnitId: string,
  source = 'manual',
): Promise<void> {
  await db.insert(orgUnitMembers).values({ organisationId, orgUnitId, userId, source });
}

export async function leaveUnit(db: TestDb, userId: string, orgUnitId: string): Promise<void> {
  await db
    .delete(orgUnitMembers)
    .where(and(eq(orgUnitMembers.userId, userId), eq(orgUnitMembers.orgUnitId, orgUnitId)));
}

export async function moveUnit(db: TestDb, id: string, parentId: string | null): Promise<void> {
  await db.update(orgUnits).set({ parentId }).where(eq(orgUnits.id, id));
}

type Status = 'invited' | 'active' | 'deactivated';

/** A status with the date the table wants beside "deactivated". */
export const withStatus = (status: Status) => ({
  status,
  deactivatedAt: status === 'deactivated' ? new Date() : null,
});

export async function setStatus(db: TestDb, userId: string, status: Status): Promise<void> {
  await db.update(users).set(withStatus(status)).where(eq(users.id, userId));
}

export interface Applied {
  enrolled: number;
  restored: number;
  removed: number;
}

/** Applies every rule of the organisation again, as the repair does. */
export async function applyAll(db: TestDb, organisationId: string): Promise<Applied> {
  const result = await db.execute(
    sql`select enrolled, restored, removed from enrolment_rules_apply(${organisationId}, null, null)`,
  );
  return result.rows[0] as unknown as Applied;
}

/** How often rules were applied in the organisation: every apply counts one up. */
export async function rulesVersion(db: TestDb, organisationId: string): Promise<number> {
  const result = await db.execute(
    sql`select version from enrolment_rule_versions where organisation_id = ${organisationId}`,
  );
  return Number((result.rows[0] as { version: string } | undefined)?.version ?? 0);
}

/** Where each enrolment row of the organisation sits on disk: it moves when a row is rewritten. */
export async function rowPlaces(db: TestDb, organisationId: string): Promise<string[]> {
  const result = await db.execute(
    sql`select id::text || ' ' || ctid::text as place from enrolments
        where organisation_id = ${organisationId} order by id`,
  );
  return (result.rows as { place: string }[]).map((row) => row.place);
}

/** Runs writes with every trigger off, to leave the tables as a missed apply would. */
export async function withoutTriggers(db: TestDb, write: () => Promise<void>): Promise<void> {
  await db.execute(sql`set session_replication_role = replica`);
  try {
    await write();
  } finally {
    await db.execute(sql`set session_replication_role = origin`);
  }
}
