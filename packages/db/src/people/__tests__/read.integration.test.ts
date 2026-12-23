import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { giveRoleRow, seedSignedIn } from '../../__tests__/people.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { findPerson, listPeople } from '../read.js';
import { type PeopleFilter } from '../types.js';
import { wholeOrganisation } from '../../unit-scope.js';

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

const names = async (org: string, filter: Partial<PeopleFilter> = {}) =>
  (await listPeople(t.db, wholeOrganisation(org), { limit: 50, ...filter })).people.map(
    (person) => person.displayName ?? person.email,
  );

describe('findPerson', () => {
  let org: string;

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
  });

  it('returns the person as the API shows them', async () => {
    const id = await seedPerson(t.db, org, { email: 'ada@example.test', displayName: 'Ada' });

    expect(await findPerson(t.db, wholeOrganisation(org), id)).toEqual({
      id,
      email: 'ada@example.test',
      displayName: 'Ada',
      status: 'invited',
      hasSignedIn: false,
      source: 'manual',
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date),
      deactivatedAt: null,
      roles: [],
    });
  });

  it('says a person has signed in without giving away the sign-in id', async () => {
    const id = await seedSignedIn(t.db, org);
    const person = await findPerson(t.db, wholeOrganisation(org), id);
    expect(person).toMatchObject({ hasSignedIn: true, status: 'active' });
    expect(JSON.stringify(person)).not.toContain('subject-');
  });

  it('lists each organisation-wide role once, with every source that gave it', async () => {
    const id = await seedPerson(t.db, org);
    await giveRoleRow(t.db, org, id, 'manager');
    await giveRoleRow(t.db, org, id, 'admin', { source: 'scim' });
    await giveRoleRow(t.db, org, id, 'admin');

    expect((await findPerson(t.db, wholeOrganisation(org), id))?.roles).toEqual([
      { role: 'admin', sources: ['manual', 'scim'] },
      { role: 'manager', sources: ['manual'] },
    ]);
  });

  it('leaves out a role held over one unit only', async () => {
    const id = await seedPerson(t.db, org);
    await giveRoleRow(t.db, org, id, 'manager', { orgUnitId: await seedUnit(t.db, org) });
    expect((await findPerson(t.db, wholeOrganisation(org), id))?.roles).toEqual([]);
  });

  it('finds nobody for an id in another organisation', async () => {
    const elsewhere = await seedPerson(t.db, await seedOrganisation(t.db));
    expect(await findPerson(t.db, wholeOrganisation(org), elsewhere)).toBeUndefined();
  });

  it('finds nobody for an id no one has', async () => {
    expect(await findPerson(t.db, wholeOrganisation(org), crypto.randomUUID())).toBeUndefined();
  });
});

describe('listPeople order and pages', () => {
  let org: string;

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    for (const displayName of ['delta', 'Bravo', 'alpha', 'Echo']) {
      await seedPerson(t.db, org, { displayName });
    }
    await seedPerson(t.db, org, { email: 'charlie@example.test' });
  });

  it('orders by name whatever its case, and by email for someone without a name', async () => {
    expect(await names(org)).toEqual(['alpha', 'Bravo', 'charlie@example.test', 'delta', 'Echo']);
  });

  it('walks every person once, in order, page after page', async () => {
    const seen: string[] = [];
    let after: PeopleFilter['after'];
    do {
      const page = await listPeople(t.db, wholeOrganisation(org), { limit: 2, after });
      expect(page.people.length).toBeLessThanOrEqual(2);
      seen.push(...page.people.map((person) => person.displayName ?? person.email));
      after = page.next ?? undefined;
    } while (after);
    expect(seen).toEqual(['alpha', 'Bravo', 'charlie@example.test', 'delta', 'Echo']);
  });

  it('says there is no next page on the last one', async () => {
    expect((await listPeople(t.db, wholeOrganisation(org), { limit: 5 })).next).toBeNull();
  });

  it('points the next page at the last person shown', async () => {
    const page = await listPeople(t.db, wholeOrganisation(org), { limit: 2 });
    expect(page.next).toEqual({ sortName: 'bravo', id: page.people[1].id });
  });

  it('keeps people with the same name apart by id, losing none across pages', async () => {
    const twins = await seedOrganisation(t.db);
    const ids = [
      await seedPerson(t.db, twins, { displayName: 'Sam' }),
      await seedPerson(t.db, twins, { displayName: 'sam' }),
      await seedPerson(t.db, twins, { displayName: 'SAM' }),
    ].sort();

    const first = await listPeople(t.db, wholeOrganisation(twins), { limit: 2 });
    const second = await listPeople(t.db, wholeOrganisation(twins), {
      limit: 2,
      after: first.next ?? undefined,
    });

    expect([...first.people, ...second.people].map((person) => person.id)).toEqual(ids);
  });

  it('shows the roles of the people on the page', async () => {
    const withRole = await seedOrganisation(t.db);
    const id = await seedPerson(t.db, withRole);
    await giveRoleRow(t.db, withRole, id, 'author');
    const { people } = await listPeople(t.db, wholeOrganisation(withRole), { limit: 50 });
    expect(people[0].roles).toEqual([{ role: 'author', sources: ['manual'] }]);
  });
});

describe('listPeople search and filters', () => {
  let org: string;
  let other: string;

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    other = await seedOrganisation(t.db);
    await seedPerson(t.db, org, { displayName: 'Ada Lovelace', email: 'ada@acme.test' });
    await seedPerson(t.db, org, { displayName: 'Grace Hopper', email: 'grace@navy.test' });
    await seedPerson(t.db, org, { displayName: '100% Real_Name', email: 'odd@acme.test' });
    await seedPerson(t.db, org, { email: 'nameless@navy.test' });
    await seedPerson(t.db, other, { displayName: 'Ada Elsewhere', email: 'ada@other.test' });
  });

  it.each([
    ['the start of a name', 'ada', ['Ada Lovelace']],
    ['the middle of a name, in any case', 'LOVEL', ['Ada Lovelace']],
    ['part of an email', 'navy.test', ['Grace Hopper', 'nameless@navy.test']],
    ['an email in any case', 'GRACE@', ['Grace Hopper']],
    ['nothing', 'zzz', []],
  ])('finds people by %s', async (_what, search, expected) => {
    expect(await names(org, { search })).toEqual(expected);
  });

  it.each([
    ['%', ['100% Real_Name']],
    ['_', ['100% Real_Name']],
    ['l_n', ['100% Real_Name']],
    ['\\', []],
  ])('reads %s in a search as that character, not as a wildcard', async (search, expected) => {
    expect(await names(org, { search })).toEqual(expected);
  });

  it('never shows a person of another organisation, whatever is searched', async () => {
    expect(await names(org, { search: 'elsewhere' })).toEqual([]);
    expect(await names(org)).not.toContain('Ada Elsewhere');
    expect(await names(other)).toEqual(['Ada Elsewhere']);
  });

  it('starts after the given position inside the caller organisation only', async () => {
    const [stranger] = (await listPeople(t.db, wholeOrganisation(other), { limit: 1 })).people;
    const page = await names(org, { after: { sortName: '', id: stranger.id } });
    expect(page).toEqual(['100% Real_Name', 'Ada Lovelace', 'Grace Hopper', 'nameless@navy.test']);
  });

  it('filters by status', async () => {
    const mixed = await seedOrganisation(t.db);
    await seedPerson(t.db, mixed, { displayName: 'Invited' });
    await seedSignedIn(t.db, mixed, { displayName: 'Active' });
    await seedPerson(t.db, mixed, {
      displayName: 'Gone',
      status: 'deactivated',
      deactivatedAt: new Date(),
    });

    expect(await names(mixed, { status: 'deactivated' })).toEqual(['Gone']);
    expect(await names(mixed, { status: 'invited' })).toEqual(['Invited']);
    expect(await names(mixed, { status: 'active' })).toEqual(['Active']);
  });

  it('filters by a role held over the whole organisation, from any source', async () => {
    const roles = await seedOrganisation(t.db);
    const both = await seedPerson(t.db, roles, { displayName: 'Both sources' });
    await giveRoleRow(t.db, roles, both, 'author');
    await giveRoleRow(t.db, roles, both, 'author', { source: 'scim' });
    const synced = await seedPerson(t.db, roles, { displayName: 'Synced' });
    await giveRoleRow(t.db, roles, synced, 'author', { source: 'scim' });
    const unitOnly = await seedPerson(t.db, roles, { displayName: 'Unit only' });
    await giveRoleRow(t.db, roles, unitOnly, 'author', { orgUnitId: await seedUnit(t.db, roles) });
    await giveRoleRow(t.db, roles, await seedPerson(t.db, roles), 'manager');

    expect(await names(roles, { role: 'author' })).toEqual(['Both sources', 'Synced']);
  });

  it('combines search, status and role', async () => {
    const all = await seedOrganisation(t.db);
    const hit = await seedSignedIn(t.db, all, { displayName: 'Mina Match' });
    await giveRoleRow(t.db, all, hit, 'author');
    await giveRoleRow(
      t.db,
      all,
      await seedPerson(t.db, all, { displayName: 'Mina Invited' }),
      'author',
    );
    await seedSignedIn(t.db, all, { displayName: 'Mina Roleless' });

    expect(await names(all, { search: 'mina', status: 'active', role: 'author' })).toEqual([
      'Mina Match',
    ]);
  });
});
