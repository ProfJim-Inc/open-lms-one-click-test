import { and, eq, sql, type SQL } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import * as schema from '../schema.js';
import { type AuditFilter } from './types.js';

const e = schema.auditEvents;

export interface AuditRow {
  id: string;
  at: string;
  action: string;
  actorType: string;
  actorId: string | null;
  targetType: string;
  targetId: string;
  details: unknown;
  requestId: string | null;
}

// Postgres keeps microseconds and a JS Date does not, so the time leaves the database as text.
const COLUMNS = sql`${e.id} as "id",
  to_char(${e.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "at",
  ${e.createdAt} as "created_at", ${e.action} as "action", ${e.actorType} as "actorType",
  ${e.actorId} as "actorId", ${e.targetType} as "targetType", ${e.targetId} as "targetId",
  ${e.details} as "details", ${e.requestId} as "requestId"`;

function conditions(organisationId: string, filter: AuditFilter): SQL {
  const { actorType, actorId, subject, from, to, after } = filter;
  return and(
    eq(e.organisationId, organisationId),
    actorType === undefined ? undefined : eq(e.actorType, actorType),
    actorId === undefined ? undefined : eq(e.actorId, actorId),
    subject === undefined ? undefined : eq(e.targetType, subject.type),
    subject === undefined ? undefined : eq(e.targetId, subject.id),
    from === undefined ? undefined : sql`${e.createdAt} >= ${from}::timestamptz`,
    to === undefined ? undefined : sql`${e.createdAt} < ${to}::timestamptz`,
    // One row comparison, so the index reads straight from the cursor on.
    after === undefined
      ? undefined
      : sql`(${e.createdAt}, ${e.id}) < (${after.at}::timestamptz, ${after.id}::uuid)`,
  ) as SQL;
}

const newestFirst = (where: SQL, rows: number) =>
  sql`select ${COLUMNS} from ${e} where ${where}
    order by ${e.createdAt} desc, ${e.id} desc limit ${rows}`;

// `action = any(...)` cannot come out of the action index in time order, so each action reads its
// own newest rows and only those few are sorted together.
function eachActionNewestFirst(where: SQL, actions: readonly string[], rows: number): SQL {
  const wanted = sql.join(
    actions.map((action) => sql`(${action}::text)`),
    sql`, `,
  );
  return sql`select page.* from (values ${wanted}) as wanted(action)
    cross join lateral (${newestFirst(sql`${where} and ${e.action} = wanted.action`, rows)}) as page
    order by page.created_at desc, page.id desc limit ${rows}`;
}

/** The statement for a page's rows and one more, which says whether there is a next page. */
export function pageStatement(organisationId: string, filter: AuditFilter): SQL {
  const where = conditions(organisationId, filter);
  const rows = filter.limit + 1;
  const actions = filter.actions && [...new Set(filter.actions)];
  if (actions === undefined || actions.length === 0) {
    return newestFirst(where, rows);
  }
  if (actions.length === 1) {
    return newestFirst(sql`${where} and ${e.action} = ${actions[0]}`, rows);
  }
  return eachActionNewestFirst(where, actions, rows);
}

export async function pageRows(
  tx: Transaction,
  organisationId: string,
  filter: AuditFilter,
): Promise<AuditRow[]> {
  const result = (await tx.execute(pageStatement(organisationId, filter))) as unknown as {
    rows: AuditRow[];
  };
  return result.rows;
}
