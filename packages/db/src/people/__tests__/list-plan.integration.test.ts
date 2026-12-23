import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { giveRoleRow } from '../../__tests__/people.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import { listPeople, peoplePageQuery } from '../read.js';
import { type PeopleFilter } from '../types.js';
import { wholeOrganisation, type UnitScope } from '../../unit-scope.js';

const PEOPLE = 100_000;

describe(`the people list with ${PEOPLE} people in one organisation`, () => {
  let t: OpenTestDb;
  let org: string;
  let everyTeam: UnitScope;
  let oneDivision: UnitScope;
  let smallTeam: UnitScope;

  // The search index is built after loading, as a restore does: far faster, and the same index.
  beforeAll(async () => {
    t = await openTestDb();
    org = await seedOrganisation(t.db);
    const found = await t.db.execute(
      sql`select indexdef from pg_indexes where indexname = 'users_search'`,
    );
    const [{ indexdef }] = found.rows as { indexdef: string }[];
    await t.db.execute(sql`drop index users_search`);
    await t.db.execute(
      sql`insert into users (organisation_id, email, display_name, status, deactivated_at)
          select ${org}::uuid, 'p' || g || '@big.test', 'Person ' || md5(g::text),
            case when g % 400 = 0 then 'deactivated' else 'invited' end,
            case when g % 400 = 0 then now() end
          from generate_series(1, ${PEOPLE}) g`,
    );
    await t.db.execute(sql.raw(indexdef));
    const [someone] = (await listPeople(t.db, wholeOrganisation(org), { limit: 1 })).people;
    await giveRoleRow(t.db, org, someone.id, 'it_admin');
    const units = async (name: string, parents: (string | null)[], each: number) => {
      const made = await t.db.execute(
        sql`insert into org_units (organisation_id, kind, name, parent_id)
            select ${org}::uuid, 'team', ${name}::text || g, parent::uuid
            from jsonb_array_elements_text(${JSON.stringify(parents)}::jsonb) parent,
              generate_series(1, ${each}::int) g
            returning id`,
      );
      return (made.rows as { id: string }[]).map((row) => row.id);
    };
    // A company of 20 divisions, each of 5 regions, each of 20 teams of 50 people.
    const [company] = await units('Company ', [null], 1);
    const divisions = await units('Division ', [company], 20);
    const teams = await units('Team ', await units('Region ', divisions, 5), 20);
    await t.db.execute(
      sql`insert into org_unit_members (organisation_id, org_unit_id, user_id)
          select ${org}::uuid, team.id::uuid, person.id
          from (select id, row_number() over (order by id) as n from users) person
          join (select id, row_number() over (order by id) as n
                from jsonb_array_elements_text(${JSON.stringify(teams)}::jsonb) id) team
            on team.n = 1 + (person.n - 1) % ${teams.length}`,
    );
    const [small] = await units('Small team ', [company], 1);
    await t.db.execute(
      sql`insert into org_unit_members (organisation_id, org_unit_id, user_id)
          select ${org}::uuid, ${small}::uuid, id from users where email in ('p1@big.test', 'p2@big.test')`,
    );
    const over = (...ids: string[]): UnitScope => ({ organisationId: org, units: ids });
    everyTeam = over(company);
    oneDivision = over(divisions[0]);
    smallTeam = over(small);
    await t.db.execute(sql`analyze`);
  }, 120_000);

  afterAll(async () => {
    await t.close();
  });

  const planOf = async (filter: Partial<PeopleFilter>, scope = wholeOrganisation(org)) => {
    const query = peoplePageQuery(t.db, scope, { limit: 50, ...filter });
    return JSON.stringify((await t.db.execute(sql`explain ${query.getSQL()}`)).rows);
  };

  it('reads a page in index order without sorting', async () => {
    const plan = await planOf({});
    expect(plan).toContain('Index Scan using users_org_sort_name');
    expect(plan).not.toContain('Sort');
  });

  it('reads a later page from its position in the index', async () => {
    const plan = await planOf({ after: { sortName: 'person 8', id: crypto.randomUUID() } });
    expect(plan).toContain('Index Scan using users_org_sort_name');
    expect(plan).toMatch(/Index Cond: .*ROW\(lower\(COALESCE\(display_name, email\)\), id\) > ROW/);
  });

  it('reads one status in index order without sorting', async () => {
    const plan = await planOf({ status: 'deactivated' });
    expect(plan).toContain('Index Scan using users_org_status_sort_name');
    expect(plan).not.toContain('Sort');
  });

  it('finds a rare term through the trigram index instead of reading everyone', async () => {
    const plan = await planOf({ search: 'c4ca4238a0b9' });
    expect(plan).toContain('Bitmap Index Scan on users_search');
    expect(plan).not.toContain('Seq Scan');
  });

  it('answers a common term by walking the order and stopping when the page is full', async () => {
    const plan = await planOf({ search: 'person' });
    expect(plan).toContain('Index Scan using users_org_sort_name');
    expect(plan).not.toContain('Sort');
  });

  it('finds the holders of a rare role from the role rows, not by reading everyone', async () => {
    const plan = await planOf({ role: 'it_admin' });
    expect(plan).toContain('Index Scan using users_id_organisation_id_unique');
    expect(plan).not.toContain('Seq Scan on users');
    expect(plan).not.toContain('users_org_sort_name');
  });

  it.each([
    ['', {}],
    [' and a common term', { search: 'person' }],
  ])(
    'finds the people of a small team%s from its places, not by reading everyone',
    async (_what, filter) => {
      const plan = await planOf(filter, smallTeam);
      expect(plan).toContain('org_unit_members');
      expect(plan).not.toContain('Seq Scan on users');
      expect(plan).not.toContain('users_org_sort_name');
      const { people } = await listPeople(t.db, smallTeam, { limit: 50, ...filter });
      expect(people.map((person) => person.email).sort()).toEqual(['p1@big.test', 'p2@big.test']);
    },
  );

  it('reads the page of a manager over the whole tree in index order, stopping when it is full', async () => {
    const plan = await planOf({}, everyTeam);
    expect(plan).toContain('Index Scan using users_org_sort_name');
    expect(plan).not.toContain('Sort Key');
    expect(plan).not.toContain('Seq Scan');
  });

  it('finds a rare term in one division through the trigram index', async () => {
    const plan = await planOf({ search: 'c4ca4238a0b9' }, oneDivision);
    expect(plan).toContain('Bitmap Index Scan on users_search');
    expect(plan).not.toContain('Seq Scan');
  });

  // `analyze` keeps some values of each column. Postgres guesses far too many matches for those.
  const kept = async (column: string): Promise<string[]> => {
    const found = await t.db.execute(
      sql`select unnest(histogram_bounds::text::text[]) as value from pg_stats
          where tablename = 'users' and attname = ${column}`,
    );
    const values = (found.rows as { value: string }[]).map((row) => row.value);
    const long = values.filter((value) => value.length >= 'p10000@big.test'.length);
    return [0.1, 0.3, 0.5, 0.7, 0.9].map((part) => long[Math.floor(long.length * part)]);
  };

  it.each([
    ['name', 'display_name', (value: string) => value.slice('Person '.length, 19)],
    ['email', 'email', (value: string) => value.slice(0, value.indexOf('@') + 1)],
  ])(
    'finds a person whose %s the statistics keep through the trigram index',
    async (_what, column, termOf) => {
      for (const value of await kept(column)) {
        for (const scope of [wholeOrganisation(org), oneDivision]) {
          const plan = await planOf({ search: termOf(value) }, scope);
          expect(plan).toContain('Bitmap Index Scan on users_search');
          expect(plan).not.toContain('Seq Scan');
        }
      }
    },
  );

  it('answers the rare term with the right person', async () => {
    const { people } = await listPeople(t.db, wholeOrganisation(org), {
      limit: 50,
      search: 'c4ca4238a0b9',
    });
    expect(people.map((person) => person.displayName)).toEqual([
      'Person c4ca4238a0b923820dcc509a6f75849b',
    ]);
  });
});
