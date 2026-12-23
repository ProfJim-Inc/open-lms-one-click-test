import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openCountingDb, seedGroup, type CountingDb } from '../../__tests__/groups.js';
import { seedOrganisation } from '../../__tests__/test-db.js';
import { listGroupMembers, listGroupsOfPerson } from '../member-lists.js';
import { findGroup, listGroups } from '../read.js';

const PEOPLE = 20_000;

describe(`with ${PEOPLE} people in one organisation, all of them in one group`, () => {
  let t: CountingDb;
  let org: string;
  let everyone: string;
  let few: string;

  beforeAll(async () => {
    t = await openCountingDb();
    org = await seedOrganisation(t.db);
    await t.db.execute(
      sql`insert into users (organisation_id, email, display_name)
          select ${org}::uuid, 'p' || n || '@big.test', 'Person ' || md5(n::text)
          from generate_series(1, ${PEOPLE}) n`,
    );
    everyone = await seedGroup(t.db, org, { name: 'Everyone' });
    few = await seedGroup(t.db, org, { name: 'A few' });
    await t.db.execute(
      sql`insert into group_members (group_id, user_id, organisation_id)
          select ${everyone}::uuid, id, organisation_id from users where organisation_id = ${org}`,
    );
    await t.db.execute(
      sql`insert into group_members (group_id, user_id, organisation_id)
          select ${few}::uuid, id, organisation_id from users
          where organisation_id = ${org} and email like 'p99%' limit 40`,
    );
    await t.db.execute(
      sql`insert into groups (organisation_id, name)
          select ${org}::uuid, 'Team ' || n from generate_series(1, 500) n`,
    );
    await t.db.execute(sql`vacuum analyze`);
  }, 120_000);

  afterAll(async () => {
    await t.close();
  });

  // The plans of the statements the call really sent, with the values it sent.
  const plansOf = async (call: () => Promise<unknown>): Promise<string> => {
    t.reset();
    await call();
    return t.plans();
  };

  it('counts the members of a group from the primary key alone', async () => {
    const plan = await plansOf(() => findGroup(t.db, org, everyone));
    expect(plan).toContain('Index Only Scan using group_members_pk');
    expect(plan).not.toContain('Seq Scan');
  });

  it('reads a later page of groups from its position in the name index', async () => {
    const plan = await plansOf(() =>
      listGroups(t.db, org, { limit: 25, after: { sortName: 'team 2', id: few } }),
    );
    expect(plan).toContain('Index Scan using groups_org_name');
    expect(plan).toMatch(/Index Cond: .*lower\(name\) >= /);
    expect(plan).not.toContain('Seq Scan');
  });

  it('reads the members of a small group without walking the organisation', async () => {
    const plan = await plansOf(() => listGroupMembers(t.db, org, few, { limit: 25 }));
    expect(plan).toContain('group_members_pk');
    expect(plan).not.toContain('Seq Scan on users');
  });

  it('finds the groups of one person from the index on the person', async () => {
    const page = await listGroupMembers(t.db, org, few, { limit: 1 });
    const personId = page?.members[0].id ?? '';
    const plan = await plansOf(() => listGroupsOfPerson(t.db, org, personId, { limit: 25 }));
    expect(plan).toContain('group_members_user');
    expect(plan).not.toContain('Seq Scan on group_members');
  });
});
