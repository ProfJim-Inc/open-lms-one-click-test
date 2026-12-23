import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openRealPostgres, type RealPostgres } from '../../__tests__/real-postgres.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import { addMembersByHand, deleteGroupByHand, removeMembersByHand } from '../by-hand.js';

const { groupMembers, groups, organisations, users } = schema;

// The in-process database has one connection, so it cannot run two writers at once. These need
// TEST_POSTGRES_URL, a real Postgres whose user may create a database; without it they are skipped.
const url = process.env.TEST_POSTGRES_URL;
const ROUNDS = 25;
const TIMEOUT = 120_000;

it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)('a group deleted while its people change', { timeout: TIMEOUT }, () => {
  let pg: RealPostgres;
  let db: Database;
  let org: string;

  beforeAll(async () => {
    pg = await openRealPostgres(url ?? '', 'group_delete_races');
    db = pg.db as unknown as Database;
  });
  afterAll(() => pg.close());
  beforeEach(async () => {
    [{ id: org }] = await pg.db.insert(organisations).values({ name: name() }).returning();
  });

  const name = () => crypto.randomUUID();
  const actor = () => ({ id: null, organisationId: org, requestId: null });
  const person = async (): Promise<string> => {
    const [{ id }] = await pg.db
      .insert(users)
      .values({ organisationId: org, email: `${name()}@example.test`, status: 'active' })
      .returning();
    return id;
  };
  const groupOf = async (...people: string[]): Promise<string> => {
    const [{ id }] = await pg.db
      .insert(groups)
      .values({ organisationId: org, name: name() })
      .returning();
    await pg.db
      .insert(groupMembers)
      .values(people.map((userId) => ({ organisationId: org, groupId: id, userId })));
    return id;
  };
  const one = async <Row>(text: string, values: unknown[] = []): Promise<Row> =>
    (await pg.pool.query(text, values)).rows[0] as Row;
  const untilOneWaits = async (): Promise<void> => {
    for (let tries = 0; tries < 200; tries += 1) {
      const { waiting } = await one<{ waiting: number }>(
        `select count(*)::int as waiting from pg_stat_activity
         where datname = current_database() and wait_event_type = 'Lock'`,
      );
      if (waiting > 0) {
        return;
      }
      await new Promise((done) => setTimeout(done, 10));
    }
    throw new Error('the deletion never waited');
  };
  const kept = (groupId: string) =>
    one<{ members: number; added: number; removed: number }>(
      `select
         (select (details->>'members')::int from audit_events
          where action = 'group.deleted' and target_id::text = $1) as members,
         count(*) filter (where action = 'group.person_added')::int as added,
         count(*) filter (where action = 'group.person_removed')::int as removed
       from audit_events where details->>'groupId' = $1`,
      [groupId],
    );

  it('waits for a removal under way, and does not count who it took out', async () => {
    const [ada, bo] = [await person(), await person()];
    const id = await groupOf(ada, bo);
    const removing = await pg.pool.connect();
    await removing.query('begin');
    await removing.query('delete from group_members where group_id = $1 and user_id = $2', [
      id,
      ada,
    ]);

    const deleting = deleteGroupByHand(db, actor(), id);
    await untilOneWaits();
    await removing.query('commit');
    removing.release();

    expect(await deleting).toBe('deleted');
    expect(await kept(id)).toMatchObject({ members: 1 });
  });

  it('counts right and never deadlocks when people come and go at the same moment', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const people = [await person(), await person(), await person(), await person()];
      const [ada, bo, cy, dee] = people;
      const id = await groupOf(ada, bo, cy);
      const [, , , deleted] = await Promise.all([
        removeMembersByHand(db, actor(), id, [cy, ada]),
        removeMembersByHand(db, actor(), id, [bo, ada]),
        addMembersByHand(db, actor(), id, [dee]),
        deleteGroupByHand(db, actor(), id),
      ]);
      expect(deleted).toBe('deleted');
      const { members, added, removed } = await kept(id);
      expect(members).toBe(people.length - 1 + added - removed);
    }
  });
});
