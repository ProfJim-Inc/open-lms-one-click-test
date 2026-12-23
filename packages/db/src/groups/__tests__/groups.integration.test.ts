import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openCountingDb,
  seedGroup,
  seedManyMembers,
  seedMember,
  type CountingDb,
} from '../../__tests__/groups.js';
import { seedOrganisation, seedPerson } from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { createGroup, deleteGroup, updateGroup } from '../change.js';
import { findGroup, listGroups } from '../read.js';
import { type GroupOutcome, type GroupRecord } from '../types.js';

const { groupMembers, groups } = schema;

let t: CountingDb;
let orgA: string;
let orgB: string;

beforeAll(async () => {
  t = await openCountingDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

function made(outcome: GroupOutcome): GroupRecord {
  if (!outcome.ok) {
    throw new Error(`refused: ${outcome.refused}`);
  }
  return outcome.group;
}
const told = (outcome: GroupOutcome): string => (outcome.ok ? 'ok' : outcome.refused);
const stored = async (id: string) => (await t.db.select().from(groups).where(eq(groups.id, id)))[0];
const names = async (organisationId: string, search?: string) =>
  (await listGroups(t.db, organisationId, { limit: 100, search })).groups.map((g) => g.name);

describe('creating a group', () => {
  it('answers the group, made by hand and empty', async () => {
    const group = made(await createGroup(t.db, orgA, { name: 'First aiders' }));
    expect(group).toMatchObject({
      name: 'First aiders',
      description: null,
      source: 'manual',
      memberCount: 0,
    });
    expect(await stored(group.id)).toMatchObject({ organisationId: orgA, sourceId: null });
  });

  it('keeps the description', async () => {
    const group = made(await createGroup(t.db, orgA, { name: 'Wardens', description: 'Floor 2' }));
    expect(group.description).toBe('Floor 2');
  });

  it('refuses a name the organisation already uses, whatever the case', async () => {
    await createGroup(t.db, orgA, { name: 'Mentors' });
    expect(told(await createGroup(t.db, orgA, { name: 'MENTORS' }))).toBe('name_taken');
  });

  it('refuses the name of a group a sync made', async () => {
    await seedGroup(t.db, orgA, { name: 'Directory staff', source: 'directory', sourceId: 'd-1' });
    expect(told(await createGroup(t.db, orgA, { name: 'directory staff' }))).toBe('name_taken');
  });

  it('takes a name another organisation uses', async () => {
    await createGroup(t.db, orgB, { name: 'Shared name' });
    expect(told(await createGroup(t.db, orgA, { name: 'Shared name' }))).toBe('ok');
  });
});

describe('reading a group', () => {
  it('finds nothing for an id of another organisation', async () => {
    const id = await seedGroup(t.db, orgB);
    expect(await findGroup(t.db, orgA, id)).toBeUndefined();
    expect(await findGroup(t.db, orgB, id)).toMatchObject({ id });
  });

  it('finds nothing for an id nobody has', async () => {
    expect(await findGroup(t.db, orgA, crypto.randomUUID())).toBeUndefined();
  });

  it('counts a person once, however many writers hold them', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const [one, two] = [await seedPerson(t.db, orgA), await seedPerson(t.db, orgA)];
    await seedMember(t.db, { organisationId: orgA, groupId, userId: one });
    await seedMember(
      t.db,
      { organisationId: orgA, groupId, userId: one },
      { source: 'rule', sourceId: 'r-1' },
    );
    await seedMember(
      t.db,
      { organisationId: orgA, groupId, userId: two },
      { source: 'rule', sourceId: 'r-1' },
    );
    expect((await findGroup(t.db, orgA, groupId))?.memberCount).toBe(2);
  });

  it('counts by the id column of groups, named with its table, on a read and on a change', async () => {
    const groupId = await seedGroup(t.db, orgA);
    t.reset();

    await findGroup(t.db, orgA, groupId);
    await updateGroup(t.db, orgA, groupId, { description: 'Counted' });

    expect(t.statements()).toHaveLength(2);
    for (const statement of t.statements()) {
      expect(statement).toContain('"group_id" = "groups"."id"');
    }
  });

  it('counts a deactivated member', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const gone = await seedPerson(t.db, orgA, { status: 'deactivated', deactivatedAt: new Date() });
    await seedMember(t.db, { organisationId: orgA, groupId, userId: gone });
    expect((await findGroup(t.db, orgA, groupId))?.memberCount).toBe(1);
  });
});

describe('listing groups', () => {
  let org: string;
  let other: string;

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    other = await seedOrganisation(t.db);
    for (const name of ['delta', 'Alpha', 'charlie', 'Bravo', 'echo 100%', 'echo_1000']) {
      await seedGroup(t.db, org, { name });
    }
    await seedGroup(t.db, other, { name: 'Bravo two' });
    await seedGroup(t.db, other, { name: 'alpha' });
  });

  it('orders by name, ignoring case', async () => {
    expect(await names(org)).toEqual([
      'Alpha',
      'Bravo',
      'charlie',
      'delta',
      'echo 100%',
      'echo_1000',
    ]);
  });

  it('never includes a group of another organisation', async () => {
    expect(await names(other)).toEqual(['alpha', 'Bravo two']);
  });

  it('walks every group once, page by page, and says when there are no more', async () => {
    const seen: string[] = [];
    let after: Parameters<typeof listGroups>[2]['after'];
    for (let pages = 0; pages < 10; pages++) {
      const page = await listGroups(t.db, org, { limit: 4, after });
      seen.push(...page.groups.map((g) => g.name));
      if (!page.next) {
        break;
      }
      after = page.next;
    }
    expect(seen).toEqual(await names(org));
  });

  it('hands out no next position when the page holds the last group', async () => {
    const page = await listGroups(t.db, org, { limit: 6 });
    expect(page.groups).toHaveLength(6);
    expect(page.next).toBeNull();
  });

  it('starts from a position, and a position from another organisation shows only own groups', async () => {
    const [, theirs] = (await listGroups(t.db, other, { limit: 100 })).groups;
    const page = await listGroups(t.db, org, {
      limit: 100,
      after: { sortName: 'bravo two', id: theirs.id },
    });
    expect(theirs.name).toBe('Bravo two');
    expect(page.groups.map((g) => g.name)).toEqual(['charlie', 'delta', 'echo 100%', 'echo_1000']);
  });

  it('finds a few letters anywhere in the name, ignoring case', async () => {
    expect(await names(org, 'RAV')).toEqual(['Bravo']);
    expect(await names(org, 'l')).toEqual(['Alpha', 'charlie', 'delta']);
  });

  it('looks for % and _ as they are typed', async () => {
    expect(await names(org, '100%')).toEqual(['echo 100%']);
    expect(await names(org, 'o_1')).toEqual(['echo_1000']);
  });

  it('gives each group its own member count', async () => {
    const counted = await seedOrganisation(t.db);
    const [full, empty] = [
      await seedGroup(t.db, counted, { name: 'zz full' }),
      await seedGroup(t.db, counted, { name: 'zz empty' }),
    ];
    await seedManyMembers(t.db, counted, full, 3);
    const page = await listGroups(t.db, counted, { limit: 100 });
    expect(page.groups.map((g) => [g.id, g.memberCount])).toEqual([
      [empty, 0],
      [full, 3],
    ]);
  });

  it('reads a page and its counts in one statement', async () => {
    t.reset();
    await listGroups(t.db, org, { limit: 100 });
    expect(t.statements()).toHaveLength(1);
  });
});

describe('changing a group', () => {
  it('renames it and keeps the rest', async () => {
    const before = made(await createGroup(t.db, orgA, { name: 'Old name', description: 'kept' }));
    const after = made(await updateGroup(t.db, orgA, before.id, { name: 'New name' }));
    expect(after).toMatchObject({ id: before.id, name: 'New name', description: 'kept' });
  });

  it('changes the description and keeps the name', async () => {
    const before = made(await createGroup(t.db, orgA, { name: 'Describe me' }));
    const after = made(await updateGroup(t.db, orgA, before.id, { description: 'now said' }));
    expect(after).toMatchObject({ name: 'Describe me', description: 'now said' });
  });

  it('clears the description when told null', async () => {
    const before = made(await createGroup(t.db, orgA, { name: 'Clear me', description: 'x' }));
    const after = made(await updateGroup(t.db, orgA, before.id, { description: null }));
    expect(after.description).toBeNull();
  });

  it('answers the member count with the changed group', async () => {
    const id = await seedGroup(t.db, orgA);
    await seedManyMembers(t.db, orgA, id, 2);
    expect(made(await updateGroup(t.db, orgA, id, { description: 'two' })).memberCount).toBe(2);
  });

  it('moves the time it was last changed', async () => {
    const id = await seedGroup(t.db, orgA);
    await t.db.execute(sql`update groups set updated_at = '2020-01-01' where id = ${id}`);
    const after = made(await updateGroup(t.db, orgA, id, { description: 'later' }));
    expect(after.updatedAt.getFullYear()).toBeGreaterThan(2020);
  });

  it('answers the group as it is when nothing is to change', async () => {
    const before = made(await createGroup(t.db, orgA, { name: 'As it is', description: 'same' }));
    const after = made(await updateGroup(t.db, orgA, before.id, {}));
    expect(after).toMatchObject({ name: 'As it is', description: 'same' });
  });

  it('refuses a name another group of the organisation has', async () => {
    await createGroup(t.db, orgA, { name: 'Taken already' });
    const id = await seedGroup(t.db, orgA);
    expect(told(await updateGroup(t.db, orgA, id, { name: 'taken ALREADY' }))).toBe('name_taken');
    expect((await stored(id)).name).not.toBe('taken ALREADY');
  });

  it('lets a group change the case of its own name', async () => {
    const before = made(await createGroup(t.db, orgA, { name: 'lower case' }));
    const after = made(await updateGroup(t.db, orgA, before.id, { name: 'Lower Case' }));
    expect(after.name).toBe('Lower Case');
  });

  it('finds nothing for a group of another organisation, and leaves it alone', async () => {
    const id = await seedGroup(t.db, orgB, { name: 'Theirs' });
    expect(told(await updateGroup(t.db, orgA, id, { name: 'Mine now' }))).toBe('not_found');
    expect((await stored(id)).name).toBe('Theirs');
  });

  it('refuses to change a group a sync made, and leaves it alone', async () => {
    const id = await seedGroup(t.db, orgA, {
      name: 'Synced',
      source: 'directory',
      sourceId: 'd-2',
    });
    expect(told(await updateGroup(t.db, orgA, id, { name: 'By hand' }))).toBe('not_manual');
    expect((await stored(id)).name).toBe('Synced');
  });
});

describe('deleting a group', () => {
  it('removes the group and every membership, whoever wrote it', async () => {
    const id = await seedGroup(t.db, orgA);
    const userId = await seedPerson(t.db, orgA);
    await seedMember(t.db, { organisationId: orgA, groupId: id, userId });
    await seedMember(
      t.db,
      { organisationId: orgA, groupId: id, userId },
      { source: 'rule', sourceId: 'r-1' },
    );

    expect(await deleteGroup(t.db, orgA, id)).toBe('deleted');

    expect(await stored(id)).toBeUndefined();
    expect(await t.db.select().from(groupMembers).where(eq(groupMembers.groupId, id))).toEqual([]);
  });

  it('leaves the people', async () => {
    const id = await seedGroup(t.db, orgA);
    const userId = await seedPerson(t.db, orgA);
    await seedMember(t.db, { organisationId: orgA, groupId: id, userId });
    await deleteGroup(t.db, orgA, id);
    const people = await t.db.select().from(schema.users).where(eq(schema.users.id, userId));
    expect(people).toHaveLength(1);
  });

  it('removes a group with 2,000 members in one statement', async () => {
    const id = await seedGroup(t.db, orgA);
    await seedManyMembers(t.db, orgA, id, 2000);
    t.reset();

    expect(await deleteGroup(t.db, orgA, id)).toBe('deleted');

    expect(t.statements()).toHaveLength(1);
    expect(await t.db.select().from(groupMembers).where(eq(groupMembers.groupId, id))).toEqual([]);
  });

  it('finds nothing for a group of another organisation, and leaves it and its members', async () => {
    const id = await seedGroup(t.db, orgB);
    await seedManyMembers(t.db, orgB, id, 2);
    expect(await deleteGroup(t.db, orgA, id)).toBe('not_found');
    expect((await findGroup(t.db, orgB, id))?.memberCount).toBe(2);
  });

  it('finds nothing for an id nobody has', async () => {
    expect(await deleteGroup(t.db, orgA, crypto.randomUUID())).toBe('not_found');
  });

  it('refuses to delete a group a sync made', async () => {
    const id = await seedGroup(t.db, orgA, { source: 'directory', sourceId: 'd-3' });
    expect(await deleteGroup(t.db, orgA, id)).toBe('not_manual');
    expect(await stored(id)).toBeDefined();
  });

  // What an enrolment rule will be: a row elsewhere that points at the group and must not be orphaned.
  it('answers in use when another table still points at the group', async () => {
    const id = await seedGroup(t.db, orgA);
    await t.db.execute(
      sql`create table points_at_group (
            group_id uuid not null, organisation_id uuid not null,
            foreign key (group_id, organisation_id) references groups (id, organisation_id)
          )`,
    );
    await t.db.execute(sql`insert into points_at_group values (${id}, ${orgA})`);

    expect(await deleteGroup(t.db, orgA, id)).toBe('in_use');

    expect(await stored(id)).toBeDefined();
    await t.db.execute(sql`drop table points_at_group`);
  });
});
