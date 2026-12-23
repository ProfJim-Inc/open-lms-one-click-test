import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { giveRoleRow, seedSignedIn } from '../../__tests__/people.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { orgUnitMembers } from '../../schema.js';
import { wholeOrganisation, type UnitScope } from '../../unit-scope.js';
import { listPeople } from '../read.js';
import { type PeopleFilter } from '../types.js';

let t: OpenTestDb;
let org: string;
let unit: string;

const names = async (filter: Partial<PeopleFilter> = {}, scope = wholeOrganisation(org)) =>
  (await listPeople(t.db, scope, { limit: 50, ...filter })).people.map(
    (person) => person.displayName,
  );

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  unit = await seedUnit(t.db, org);
  await seedSignedIn(t.db, org, { displayName: 'Learner active' });
  await seedPerson(t.db, org, { displayName: 'Learner invited' });
  await seedPerson(t.db, org, {
    displayName: 'Learner gone',
    status: 'deactivated',
    deactivatedAt: new Date(),
  });
  const creator = await seedSignedIn(t.db, org, { displayName: 'Creator' });
  await giveRoleRow(t.db, org, creator, 'author');
  const synced = await seedPerson(t.db, org, { displayName: 'Synced admin' });
  await giveRoleRow(t.db, org, synced, 'admin', { source: 'scim' });
  const overUnit = await seedSignedIn(t.db, org, { displayName: 'Team manager' });
  await giveRoleRow(t.db, org, overUnit, 'manager', { orgUnitId: unit });
});

afterAll(async () => {
  await t.close();
});

describe('listPeople, asked for people who hold no role', () => {
  it('lists the people nobody gave a role, whatever their status', async () => {
    expect(await names({ noRole: true })).toEqual([
      'Learner active',
      'Learner gone',
      'Learner invited',
    ]);
  });

  it('leaves out a person whose only role is over one unit', async () => {
    expect(await names({ noRole: true })).not.toContain('Team manager');
  });

  it('leaves out a person whose role came from a sync', async () => {
    expect(await names({ noRole: true })).not.toContain('Synced admin');
  });

  it.each([
    ['active', ['Learner active']],
    ['invited', ['Learner invited']],
    ['deactivated', ['Learner gone']],
  ] as const)('still filters by the status %s on its own', async (status, expected) => {
    expect(await names({ noRole: true, status })).toEqual(expected);
  });

  it('combines with a search', async () => {
    expect(await names({ noRole: true, search: 'gone' })).toEqual(['Learner gone']);
  });

  it('does not read a role held in another organisation', async () => {
    const other = await seedOrganisation(t.db);
    const there = await seedPerson(t.db, other, { displayName: 'Elsewhere' });
    await giveRoleRow(t.db, other, there, 'author');
    expect(await names({ noRole: true })).not.toContain('Elsewhere');
  });

  it('stays inside the units the caller may see', async () => {
    const [active] = (await listPeople(t.db, wholeOrganisation(org), { limit: 1, noRole: true }))
      .people;
    await t.db
      .insert(orgUnitMembers)
      .values({ organisationId: org, orgUnitId: unit, userId: active.id });
    const oneTeam: UnitScope = { organisationId: org, units: [unit] };
    expect(await names({ noRole: true }, oneTeam)).toEqual(['Learner active']);
  });

  it('changes nothing for a list that does not ask', async () => {
    expect(await names()).toHaveLength(6);
    expect(await names({ role: 'author' })).toEqual(['Creator']);
  });
});
