import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openRealPostgres, type RealPostgres } from '../../__tests__/real-postgres.js';
import { type ScimActor } from '../../audit.js';
import { type Database } from '../../sign-in.js';
import { addGroupMembers, changeScimGroup, createScimGroup } from '../index.js';

// These need TEST_POSTGRES_URL, a real Postgres whose user may create a database.
const url = process.env.TEST_POSTGRES_URL;
const FEW = 1000;
const MANY = 8000;
const A_STALL = 500;

describe.skipIf(!url)('a directory that sends a large group at once', { timeout: 180_000 }, () => {
  let pg: RealPostgres;
  let db: Database;

  beforeAll(async () => {
    pg = await openRealPostgres(url ?? '', 'group_members_scale');
    db = pg.db as unknown as Database;
  });

  afterAll(async () => {
    await pg.close();
  });

  // People and group are new each time, as at a first sync: Postgres has no statistics on them.
  async function sync(people: number) {
    const { rows } = await pg.pool.query<{ id: string }>(
      'insert into organisations (name) values ($1) returning id',
      [`${people} people`],
    );
    const organisationId = rows[0].id;
    const everyone = await pg.pool.query<{ id: string }>(
      `insert into users (organisation_id, email, status)
       select $1, n || '@example.test', 'active' from generate_series(1, $2) n returning id`,
      [organisationId, people],
    );
    const ids = everyone.rows.map((row) => row.id);
    const actor: ScimActor = {
      type: 'scim_token',
      id: crypto.randomUUID(),
      organisationId,
      requestId: null,
    };
    const { id } = await createScimGroup(db, actor, { name: 'Everyone', memberIds: [] });
    const timed = async (run: () => Promise<unknown>): Promise<number> => {
      const started = performance.now();
      await run();
      return Math.round(performance.now() - started);
    };
    const replace = (members: string[], groupId = id) =>
      timed(async () => {
        const changes = { members: [{ op: 'replace' as const, ids: members }] };
        const group = await changeScimGroup(db, actor, groupId, changes);
        expect(group.memberIds).toHaveLength(members.length);
      });
    const byHand = () => timed(() => addGroupMembers(db, organisationId, id, ids));

    const added = await replace(ids);
    const removed = await replace([]);
    const addedByHand = await byHand();
    const alreadyThere = await byHand();
    const ruled = await createScimGroup(db, actor, { name: 'With a course', memberIds: [] });
    await pg.pool.query(
      `with course as (
         insert into courses (organisation_id, title) values ($1, 'For everyone') returning id
       )
       insert into enrolment_rules (organisation_id, course_id, kind, group_id)
       select $1, id, 'group', $2 from course`,
      [organisationId, ruled.id],
    );
    const addedUnderARule = await replace(ids, ruled.id);
    return { added, removed, addedByHand, alreadyThere, addedUnderARule };
  }

  it('waits in line with the number of people, not with its square', async () => {
    const few = await sync(FEW);
    const many = await sync(MANY);
    console.info(`group members, in ms: ${JSON.stringify({ [FEW]: few, [MANY]: many })}`);

    // Eight times the people. The square would be 64 times.
    const slow = Object.entries(few).filter(
      ([step, took]) => many[step as keyof typeof many] > took * 16 + A_STALL,
    );
    expect(slow).toEqual([]);
  });
});
