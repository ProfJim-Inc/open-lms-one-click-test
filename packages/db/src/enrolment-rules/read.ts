import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
import { findCourse } from '../courses/authoring.js';
import { toPage, type Page } from '../courses/paging.js';
import { timeText } from '../courses/raw.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { type NamedRuleTarget, type RuleKey, type RuleRecord } from './types.js';

const { enrolmentRules, groups, orgUnits } = schema;

type RuleRow = typeof enrolmentRules.$inferSelect;

interface NamedRow {
  rule: RuleRow;
  groupName: string | null;
  unitName: string | null;
  at: string;
}

function targetOf({ rule, groupName, unitName }: NamedRow): NamedRuleTarget {
  if (rule.groupId !== null) {
    return { kind: 'group', groupId: rule.groupId, name: groupName ?? '' };
  }
  if (rule.orgUnitId !== null) {
    const { orgUnitId, includeDescendants } = rule;
    return { kind: 'unit', orgUnitId, includeDescendants, name: unitName ?? '' };
  }
  return { kind: 'organisation' };
}

const toRule = (row: NamedRow): RuleRecord => ({
  id: row.rule.id,
  courseId: row.rule.courseId,
  target: targetOf(row),
  createdAt: row.rule.createdAt,
});

function namedRules(db: Database, where: SQL | undefined) {
  return db
    .select({
      rule: enrolmentRules,
      groupName: groups.name,
      unitName: orgUnits.name,
      at: timeText(sql`${enrolmentRules.createdAt}`),
    })
    .from(enrolmentRules)
    .leftJoin(groups, eq(groups.id, enrolmentRules.groupId))
    .leftJoin(orgUnits, eq(orgUnits.id, enrolmentRules.orgUnitId))
    .where(where);
}

export async function findEnrolmentRule(db: Database, id: string): Promise<RuleRecord | undefined> {
  const [row] = await namedRules(db, eq(enrolmentRules.id, id));
  return row ? toRule(row) : undefined;
}

export interface RuleListRequest {
  organisationId: string;
  courseId: string;
  after?: RuleKey;
  limit: number;
}

/** The rules of a course, oldest first. Undefined when the course is not in the organisation. */
export async function listEnrolmentRules(
  db: Database,
  request: RuleListRequest,
): Promise<Page<RuleRecord, RuleKey> | undefined> {
  const { organisationId, courseId, after, limit } = request;
  if (!(await findCourse(db, organisationId, courseId))) {
    return undefined;
  }
  const beyond = after
    ? sql`(${enrolmentRules.createdAt}, ${enrolmentRules.id}) > (${after.at}::timestamptz, ${after.id}::uuid)`
    : undefined;
  const rows = await namedRules(
    db,
    and(
      eq(enrolmentRules.courseId, courseId),
      eq(enrolmentRules.organisationId, organisationId),
      beyond,
    ),
  )
    .orderBy(asc(enrolmentRules.createdAt), asc(enrolmentRules.id))
    .limit(limit + 1);
  const page = toPage(rows, limit, (row) => ({ at: row.at, id: row.rule.id }));
  return { items: page.items.map(toRule), next: page.next };
}
