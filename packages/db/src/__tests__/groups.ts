import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '../schema.js';
import { openTestClient, type TestDb } from './test-db.js';

const { groupMembers, groups } = schema;

type NewGroup = typeof groups.$inferInsert;

let counter = 0;

/** A group written straight to the table, as a sync would. */
export async function seedGroup(
  db: TestDb,
  organisationId: string,
  overrides: Partial<NewGroup> = {},
): Promise<string> {
  const [group] = await db
    .insert(groups)
    .values({ organisationId, name: `group ${++counter}`, ...overrides })
    .returning();
  return group.id;
}

export interface Writer {
  source: string;
  sourceId: string;
}

/** A membership written straight to the table, by hand unless a writer is given. */
export async function seedMember(
  db: TestDb,
  member: { organisationId: string; groupId: string; userId: string },
  writer?: Writer,
): Promise<void> {
  await db.insert(groupMembers).values({ ...member, ...writer });
}

/** Many people at once, each a hand-added member of the group. */
export async function seedManyMembers(
  db: TestDb,
  organisationId: string,
  groupId: string,
  count: number,
): Promise<void> {
  const tag = ++counter;
  await db.execute(
    sql`with people as (
          insert into users (organisation_id, email, display_name)
          select ${organisationId}::uuid, 'bulk' || ${tag}::text || '-' || n || '@example.test',
            'Bulk ' || lpad(n::text, 6, '0')
          from generate_series(1, ${count}::int) n
          returning id
        )
        insert into group_members (group_id, user_id, organisation_id)
        select ${groupId}::uuid, id, ${organisationId}::uuid from people`,
  );
}

interface Sent {
  query: string;
  params: unknown[];
}

export interface CountingDb {
  db: TestDb;
  /** Every statement sent since the last `reset`. */
  statements: () => string[];
  /** How Postgres would run each of them, as one text. */
  plans: () => Promise<string>;
  reset: () => void;
  close: () => Promise<void>;
}

/** A test database that records each statement: to count them, and to read their plans. */
export async function openCountingDb(): Promise<CountingDb> {
  const client = await openTestClient();
  let sent: Sent[] = [];
  const db = drizzle(client, {
    schema,
    logger: {
      logQuery: (query, params) => {
        sent.push({ query, params });
      },
    },
  });
  const plans = async (): Promise<string> => {
    const explained = [];
    for (const { query, params } of sent) {
      explained.push((await client.query(`explain ${query}`, params)).rows);
    }
    return JSON.stringify(explained);
  };
  return {
    db,
    statements: () => sent.map(({ query }) => query),
    plans,
    reset: () => {
      sent = [];
    },
    close: () => client.close(),
  };
}
