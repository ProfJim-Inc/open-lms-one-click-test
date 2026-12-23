import { sql, type SQL } from 'drizzle-orm';
import { toPage, type Page } from '../courses/paging.js';
import { rowsOf, timeText } from '../courses/raw.js';
import { type Database } from '../sign-in.js';
import { type UnitScope } from '../unit-scope.js';
import {
  COMPLETE,
  OVERDUE,
  personInScope,
  PROGRESS,
  STANDING,
  STANDING_COLUMNS,
  type StandingRow,
} from './standing.js';
import { type PathKey } from './types.js';

export interface PathCounts {
  id: string;
  title: string;
  learners: number;
  completed: number;
  overdue: number;
}

// Someone who sees some units only learns of a path when one of their people is on it.
const visible = (scope: UnitScope) =>
  scope.units === 'all'
    ? sql`true`
    : sql`exists (select 1 from learning_path_learners l
        join users u on u.id = l.user_id
        where l.path_id = p.id and ${STANDING} and ${personInScope(scope)})`;

/** The paths the caller may ask about, by title without regard to case. */
export async function listReportedPaths(
  db: Database,
  scope: UnitScope,
  { after, limit }: { after?: PathKey; limit: number },
): Promise<Page<{ id: string; title: string }, PathKey>> {
  const rows = await rowsOf<{ id: string; title: string; sortTitle: string }>(
    db,
    sql`select p.id::text as "id", p.title, lower(p.title) as "sortTitle"
        from learning_paths p
        where p.organisation_id = ${scope.organisationId} and ${visible(scope)}
          and ${after ? sql`(lower(p.title), p.id) > (${after.title}, ${after.id}::uuid)` : sql`true`}
        order by lower(p.title), p.id
        limit ${limit + 1}`,
  );
  const page = toPage(rows, limit, (row) => ({ title: row.sortTitle, id: row.id }));
  return { ...page, items: page.items.map(({ id, title }) => ({ id, title })) };
}

/** How many people the caller may see are on the path, done, and late. */
export async function pathCounts(
  db: Database,
  scope: UnitScope,
  pathId: string,
): Promise<PathCounts | undefined> {
  const [found] = await rowsOf<PathCounts>(
    db,
    sql`select p.id::text as "id", p.title, n.learners as "learners",
          n.completed as "completed", n.overdue as "overdue"
        from learning_paths p
        cross join lateral (
          select count(*)::int as learners,
            (count(*) filter (where ${COMPLETE}))::int as completed,
            (count(*) filter (where ${OVERDUE}))::int as overdue
          from learning_path_learners l
          join users u on u.id = l.user_id
          ${PROGRESS}
          where l.path_id = p.id and ${STANDING} and ${personInScope(scope)}
        ) n
        where p.id = ${pathId} and p.organisation_id = ${scope.organisationId}
          and ${visible(scope)}`,
  );
  return found;
}

export interface PathLearnerRow extends StandingRow {
  userId: string;
  displayName: string | null;
  /** Only for someone without a name. */
  email: string | null;
}

/** The last person of a page: their due date as text (`infinity` for none) and id. */
export interface PathLearnerKey {
  due: string;
  id: string;
}

export interface PathLearnersFilter {
  pathId: string;
  status: 'overdue' | 'all';
  after?: PathLearnerKey;
  limit: number;
}

// What is left after a page, in the order of the index on the path: those with a due date, then
// those without. Asked as one condition with an "or", Postgres reads and sorts everyone left.
function partsAfter(key: PathLearnerKey | undefined): SQL[] {
  if (!key) {
    return [sql`true`];
  }
  const { due, id } = key;
  return due === 'infinity'
    ? [sql`l.due_at is null and l.user_id > ${id}::uuid`]
    : [sql`(l.due_at, l.user_id) > (${due}::timestamptz, ${id}::uuid)`, sql`l.due_at is null`];
}

type Listed = PathLearnerRow & { dueKey: string };

function peopleOn(
  scope: UnitScope,
  { pathId, status }: PathLearnersFilter,
  part: SQL,
  limit: number,
) {
  return sql`select l.user_id::text as "userId", u.display_name as "displayName",
      case when u.display_name is null then u.email end as "email",
      case when l.due_at is null then 'infinity' else ${timeText(sql`l.due_at`)} end as "dueKey",
      ${STANDING_COLUMNS}
    from learning_path_learners l
    join users u on u.id = l.user_id
    ${PROGRESS}
    where l.path_id = ${pathId} and ${STANDING} and ${personInScope(scope)}
      and ${status === 'overdue' ? OVERDUE : sql`true`} and ${part}
    order by l.due_at, l.user_id
    limit ${limit}`;
}

/** The people on a path the caller may see, most overdue first. Undefined: no such path. */
export async function listPathLearners(
  db: Database,
  scope: UnitScope,
  filter: PathLearnersFilter,
): Promise<Page<PathLearnerRow, PathLearnerKey> | undefined> {
  const { pathId, after, limit } = filter;
  const [path] = await rowsOf<{ id: string }>(
    db,
    sql`select p.id from learning_paths p where p.id = ${pathId}
        and p.organisation_id = ${scope.organisationId} and ${visible(scope)}`,
  );
  if (!path) {
    return undefined;
  }
  const rows: Listed[] = [];
  for (const part of partsAfter(after)) {
    const wanted = limit + 1 - rows.length;
    if (wanted > 0) {
      rows.push(...(await rowsOf<Listed>(db, peopleOn(scope, filter, part, wanted))));
    }
  }
  const page = toPage(rows, limit, (row) => ({ due: row.dueKey, id: row.userId }));
  return { ...page, items: page.items.map(({ dueKey: _key, ...row }) => row) };
}
