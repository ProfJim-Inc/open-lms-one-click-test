import { and, desc, eq, sql } from 'drizzle-orm';
import { toPage, type Page } from '../courses/paging.js';
import { timeText } from '../courses/raw.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { pathIn } from './paths.js';
import {
  type AssignmentKey,
  type AssignmentRecord,
  type DueValues,
  type NamedAssignmentTarget,
} from './types.js';

const { groups, learningPathAssignments: a, learningPaths, orgUnits, users } = schema;

type AssignmentRow = typeof a.$inferSelect;

export function dueOf(row: Pick<AssignmentRow, 'dueAt' | 'dueDays'>): DueValues {
  if (row.dueAt !== null) {
    return { kind: 'fixed', at: row.dueAt.toISOString() };
  }
  return row.dueDays === null ? { kind: 'none' } : { kind: 'relative', days: row.dueDays };
}

export const dueColumns = (due: DueValues) => ({
  dueAt: due.kind === 'fixed' ? new Date(due.at) : null,
  dueDays: due.kind === 'relative' ? due.days : null,
});

interface Named {
  row: AssignmentRow;
  person: string | null;
  group: string | null;
  unit: string | null;
}

function targetOf({ row, person, group, unit }: Named): NamedAssignmentTarget {
  switch (row.kind) {
    case 'person':
      return { kind: 'person', userId: row.userId as string, name: person ?? '' };
    case 'group':
      return { kind: 'group', groupId: row.groupId as string, name: group ?? '' };
    case 'unit': {
      const { includeDescendants } = row;
      return {
        kind: 'unit',
        orgUnitId: row.orgUnitId as string,
        includeDescendants,
        name: unit ?? '',
      };
    }
    default:
      return { kind: 'organisation' };
  }
}

const toRecord = (named: Named): AssignmentRecord => ({
  id: named.row.id,
  pathId: named.row.pathId,
  target: targetOf(named),
  due: dueOf(named.row),
  createdAt: named.row.createdAt,
});

const at = timeText(sql`${a.createdAt}`);

function namedAssignments(db: Database) {
  return db
    .select({
      row: a,
      person: sql<string | null>`coalesce(${users.displayName}, ${users.email})`,
      group: groups.name,
      unit: orgUnits.name,
      at,
    })
    .from(a)
    .leftJoin(users, eq(users.id, a.userId))
    .leftJoin(groups, eq(groups.id, a.groupId))
    .leftJoin(orgUnits, eq(orgUnits.id, a.orgUnitId));
}

export async function findAssignment(
  db: Database,
  organisationId: string,
  id: string,
): Promise<AssignmentRecord | undefined> {
  const [found] = await namedAssignments(db).where(
    and(eq(a.id, id), eq(a.organisationId, organisationId)),
  );
  return found && toRecord(found);
}

export interface AssignmentFilter {
  organisationId: string;
  pathId: string;
  after?: AssignmentKey;
  limit: number;
}

/** Newest first. Undefined when the organisation has no such path. */
export async function listAssignments(
  db: Database,
  { organisationId, pathId, after, limit }: AssignmentFilter,
): Promise<Page<AssignmentRecord, AssignmentKey> | undefined> {
  const [path] = await db
    .select({ id: learningPaths.id })
    .from(learningPaths)
    .where(pathIn(organisationId, pathId));
  if (!path) {
    return undefined;
  }
  const rows = await namedAssignments(db)
    .where(
      and(
        eq(a.pathId, pathId),
        after
          ? sql`(${a.createdAt}, ${a.id}) < (${after.at}::timestamptz, ${after.id})`
          : undefined,
      ),
    )
    .orderBy(desc(a.createdAt), desc(a.id))
    .limit(limit + 1);
  const page = toPage(rows, limit, (row) => ({ at: row.at, id: row.row.id }));
  return { ...page, items: page.items.map(toRecord) };
}
