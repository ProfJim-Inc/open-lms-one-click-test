import { auto_explain } from '@electric-sql/pglite/contrib/auto_explain';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '../schema.js';
import { MIGRATIONS_FOLDER, openTestClient, type OpenTestDb } from './test-db.js';

export interface Work {
  /** The most rows one step of the plan read only to throw away, counting each time it ran. */
  thrownAway: number;
  /** The most rows one step looked up one by one in a list of ids, instead of using an index. */
  searchedInAList: number;
}

/**
 * The works that grow faster than the people. A step may read a few times the people for nothing,
 * never each of them for each. Rows looked up in a list cost the length of the list each, so only a
 * small table may be read that way.
 */
export const tooMuch = (work: Record<string, Work>, people: number) =>
  Object.entries(work).filter(
    ([, { thrownAway, searchedInAList }]) => thrownAway > people * 4 || searchedInAList > 1000,
  );

export interface ExplainedDb extends OpenTestDb {
  /**
   * Runs the statement and reads what its plans really did. Either number is about the square of
   * the people when each is compared with each. It sees the statements inside functions and
   * triggers too, which a plain `explain` does not show.
   */
  workOf: (statement: SQL) => Promise<Work>;
}

const STEP = /actual rows=([\d.]+) loops=(\d+)/;
const THROWN_AWAY = /Rows Removed by (?:Join )?Filter: (\d+)/;
const LIST_FILTER = /^\s*Filter: .*= ANY \(\(InitPlan/;

/** Lines about a step follow the line that has its rows and loops, before any step under it. */
function readPlan(plan: string): Work {
  const work: Work = { thrownAway: 0, searchedInAList: 0 };
  let [rows, loops, byList] = [0, 1, false];
  const search = (tested: number) => {
    work.searchedInAList = Math.max(work.searchedInAList, byList ? tested * loops : 0);
  };
  for (const line of plan.split('\n')) {
    const step = STEP.exec(line);
    if (step) {
      [rows, loops, byList] = [Number(step[1]), Number(step[2]), false];
    }
    if (LIST_FILTER.test(line)) {
      byList = true;
      search(rows);
    }
    const thrown = THROWN_AWAY.exec(line);
    if (thrown) {
      work.thrownAway = Math.max(work.thrownAway, Number(thrown[1]) * loops);
      search(rows + Number(thrown[1]));
    }
  }
  return work;
}

export async function openExplainedDb(): Promise<ExplainedDb> {
  const client = await openTestClient(MIGRATIONS_FOLDER, { pg_trgm, auto_explain });
  const db = drizzle(client, { schema });
  await client.exec(`
    load 'auto_explain';
    set auto_explain.log_min_duration = 0;
    set auto_explain.log_nested_statements = on;
    set auto_explain.log_analyze = on;
    set auto_explain.log_timing = off;
    set auto_explain.log_level = notice;`);
  const dialect = new PgDialect();
  const workOf = async (statement: SQL): Promise<Work> => {
    const plans: string[] = [];
    const { sql: text, params } = dialect.sqlToQuery(statement);
    await client.query(text, params, { onNotice: ({ message }) => plans.push(message ?? '') });
    if (plans.length === 0) {
      throw new Error('no plan was reported');
    }
    const works = plans.map(readPlan);
    return {
      thrownAway: Math.max(...works.map((work) => work.thrownAway)),
      searchedInAList: Math.max(...works.map((work) => work.searchedInAList)),
    };
  };
  return { db, workOf, close: () => client.close() };
}
