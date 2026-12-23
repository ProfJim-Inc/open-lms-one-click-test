import { sql } from 'drizzle-orm';
import { toPage, type Page } from '../courses/paging.js';
import { rowsOf, timeText } from '../courses/raw.js';
import { type Database } from '../sign-in.js';
import { HAS_COURSES, PROGRESS, STANDING_COLUMNS, type StandingRow } from './standing.js';

export interface Learner {
  organisationId: string;
  userId: string;
}

export interface MyPathRow extends StandingRow {
  id: string;
  title: string;
  description: string | null;
  nextCourse: { id: string; title: string } | null;
}

export interface MyCourseRow {
  id: string;
  title: string;
  completedAt: string | null;
}

/** The last path of a page: its due date as text (`infinity` for none) and its learner row. */
export interface MyPathKey {
  due: string;
  id: string;
}

// The first published course in order that the learner has not completed.
const NEXT_COURSE = sql`(select json_build_object('id', c.id, 'title', c.title)
  from learning_path_courses pc
  join courses c on c.id = pc.course_id and c.published
  left join enrolments e on e.user_id = l.user_id and e.course_id = pc.course_id
  where pc.path_id = l.path_id and e.completed_at is null
  order by pc.position, c.id limit 1)`;

const DUE_KEY = sql`coalesce(l.due_at, 'infinity'::timestamptz)`;

function myPaths(learner: Learner, where: ReturnType<typeof sql>, limit: number) {
  return sql`select p.id::text as "id", p.title, p.description, ${NEXT_COURSE} as "nextCourse",
      l.id::text as "row", case when l.due_at is null then 'infinity'
        else ${timeText(sql`l.due_at`)} end as "dueKey",
      ${STANDING_COLUMNS}
    from learning_path_learners l
    join learning_paths p on p.id = l.path_id
    ${PROGRESS}
    where l.user_id = ${learner.userId} and l.organisation_id = ${learner.organisationId}
      and l.removed_at is null and ${HAS_COURSES} and ${where}
    order by ${DUE_KEY}, l.id
    limit ${limit}`;
}

type Listed = MyPathRow & { row: string; dueKey: string };

const strip = ({ row: _row, dueKey: _key, ...path }: Listed): MyPathRow => path;

/** My paths with a published course, the one due soonest first; those with no due date last. */
export async function listMyPaths(
  db: Database,
  learner: Learner,
  { after, limit }: { after?: MyPathKey; limit: number },
): Promise<Page<MyPathRow, MyPathKey>> {
  const where = after
    ? sql`(${DUE_KEY}, l.id) > (${after.due}::timestamptz, ${after.id}::uuid)`
    : sql`true`;
  const rows = await rowsOf<Listed>(db, myPaths(learner, where, limit + 1));
  const page = toPage(rows, limit, (row) => ({ due: row.dueKey, id: row.row }));
  return { ...page, items: page.items.map(strip) };
}

/** One of my paths with its published courses in order; undefined unless I am on it and it has one. */
export async function findMyPath(
  db: Database,
  learner: Learner,
  pathId: string,
): Promise<(MyPathRow & { courses: MyCourseRow[] }) | undefined> {
  const [found] = await rowsOf<Listed>(db, myPaths(learner, sql`l.path_id = ${pathId}`, 1));
  if (!found) {
    return undefined;
  }
  const courses = await rowsOf<MyCourseRow>(
    db,
    sql`select c.id::text as "id", c.title,
          case when e.completed_at is null then null
            else ${timeText(sql`e.completed_at`)} end as "completedAt"
        from learning_path_courses pc
        join courses c on c.id = pc.course_id and c.published
        left join enrolments e on e.user_id = ${learner.userId} and e.course_id = pc.course_id
        where pc.path_id = ${pathId}
        order by pc.position, c.id`,
  );
  return { ...strip(found), courses };
}
