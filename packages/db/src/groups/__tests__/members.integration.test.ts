import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openCountingDb,
  seedGroup,
  seedManyMembers,
  seedMember,
  type CountingDb,
  type Writer,
} from '../../__tests__/groups.js';
import { seedOrganisation, seedPerson } from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import {
  addGroupMembers,
  addMembersFrom,
  removeGroupMembers,
  removeMembersFrom,
} from '../member-changes.js';
import { listGroupMembers, listGroupsOfPerson, memberListPosition } from '../member-lists.js';
import { findGroup } from '../read.js';
import { type GroupListPosition } from '../types.js';

const { groupMembers, users } = schema;

const RULE: Writer = { source: 'rule', sourceId: 'r-1' };
const SYNC: Writer = { source: 'directory', sourceId: '' };
const GONE = { status: 'deactivated', deactivatedAt: new Date() } as const;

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

const person = (organisationId = orgA, overrides: Parameters<typeof seedPerson>[2] = {}) =>
  seedPerson(t.db, organisationId, overrides);
const hold = (groupId: string, userId: string, writer?: Writer, organisationId = orgA) =>
  seedMember(t.db, { organisationId, groupId, userId }, writer);
const rowsOf = (groupId: string, userId?: string) =>
  t.db
    .select({ userId: groupMembers.userId, source: groupMembers.source })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, groupId),
        userId === undefined ? undefined : eq(groupMembers.userId, userId),
      ),
    );
const sourcesOf = async (groupId: string, userId: string) =>
  (await rowsOf(groupId, userId)).map((row) => row.source).sort();

async function everyMember(organisationId: string, groupId: string, limit: number) {
  const seen = [];
  let after: GroupListPosition | undefined;
  for (let pages = 0; pages < 50; pages++) {
    const page = await listGroupMembers(t.db, organisationId, groupId, { limit, after });
    seen.push(...(page?.members ?? []));
    if (!page?.next) {
      break;
    }
    after = page.next;
  }
  return seen;
}

// A first sync writes people and groups moments before the members, so Postgres has no statistics
// on them. A "Join Filter" is where a plan compares every person with every id that was sent.
describe('a long list, before Postgres has analysed the people', () => {
  it.each(['scim', 'manual'] as const)(
    'is never compared with every person, one by one (%s)',
    async (source) => {
      const org = await seedOrganisation(t.db);
      const [groupId, pool] = [await seedGroup(t.db, org), await seedGroup(t.db, org)];
      await seedManyMembers(t.db, org, pool, 4000);
      const ids = (await rowsOf(pool)).map((row) => row.userId);
      t.reset();

      await addMembersFrom(t.db, org, groupId, ids, source);
      await removeMembersFrom(t.db, org, groupId, ids, source);

      const plans = await t.plans();
      expect(plans).toContain('Insert on group_members');
      expect(plans).toContain('Delete on group_members');
      expect(plans).not.toContain('Join Filter');
    },
  );
});

describe('adding people to a group', () => {
  it('writes a hand membership for each and answers them as added', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const [one, two] = [await person(), await person()];

    const answer = await addGroupMembers(t.db, orgA, groupId, [one, two]);

    expect(answer).toEqual({ added: [one, two], alreadyMembers: [], notAdded: [] });
    expect(await sourcesOf(groupId, one)).toEqual(['manual']);
    expect(await sourcesOf(groupId, two)).toEqual(['manual']);
  });

  it('changes nothing the second time and says they were already members', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const one = await person();
    await addGroupMembers(t.db, orgA, groupId, [one]);

    const again = await addGroupMembers(t.db, orgA, groupId, [one]);

    expect(again).toEqual({ added: [], alreadyMembers: [one], notAdded: [] });
    expect(await rowsOf(groupId)).toHaveLength(1);
  });

  it('adds a person who has not signed in yet', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const invited = await person(orgA, { status: 'invited' });
    expect((await addGroupMembers(t.db, orgA, groupId, [invited]))?.added).toEqual([invited]);
  });

  it('says the same of a person from another organisation as of an id nobody has', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const [outsider, nobody] = [await person(orgB), crypto.randomUUID()];

    const answer = await addGroupMembers(t.db, orgA, groupId, [outsider, nobody]);

    expect(answer).toEqual({
      added: [],
      alreadyMembers: [],
      notAdded: [
        { personId: outsider, reason: 'not_found' },
        { personId: nobody, reason: 'not_found' },
      ],
    });
  });

  it('writes nothing for a person from another organisation in a mixed batch', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const [insider, outsider] = [await person(), await person(orgB)];

    const answer = await addGroupMembers(t.db, orgA, groupId, [outsider, insider]);

    expect(answer?.added).toEqual([insider]);
    expect(await rowsOf(groupId)).toEqual([{ userId: insider, source: 'manual' }]);
    expect(await t.db.select().from(groupMembers).where(eq(groupMembers.userId, outsider))).toEqual(
      [],
    );
  });

  it('does not add a deactivated person and says why', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const gone = await person(orgA, GONE);

    const answer = await addGroupMembers(t.db, orgA, groupId, [gone]);

    expect(answer?.notAdded).toEqual([{ personId: gone, reason: 'deactivated' }]);
    expect(await rowsOf(groupId)).toEqual([]);
  });

  it('says a deactivated person who was added before is already a member', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const gone = await person(orgA, GONE);
    await hold(groupId, gone);

    const answer = await addGroupMembers(t.db, orgA, groupId, [gone]);

    expect(answer).toEqual({ added: [], alreadyMembers: [gone], notAdded: [] });
  });

  it('gives a hand membership to a person only a rule holds, beside the rule’s', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const one = await person();
    await hold(groupId, one, RULE);

    const answer = await addGroupMembers(t.db, orgA, groupId, [one]);

    expect(answer?.added).toEqual([one]);
    expect(await sourcesOf(groupId, one)).toEqual(['manual', 'rule']);
  });

  it('puts every id in exactly one list, in the order asked', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const [fresh, already, gone, outsider] = [
      await person(),
      await person(),
      await person(orgA, GONE),
      await person(orgB),
    ];
    await hold(groupId, already);

    const answer = await addGroupMembers(t.db, orgA, groupId, [gone, already, outsider, fresh]);

    expect(answer).toEqual({
      added: [fresh],
      alreadyMembers: [already],
      notAdded: [
        { personId: gone, reason: 'deactivated' },
        { personId: outsider, reason: 'not_found' },
      ],
    });
  });

  it('takes an id given twice, or in capitals, as one person', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const one = await person();

    const answer = await addGroupMembers(t.db, orgA, groupId, [one, one.toUpperCase(), one]);

    expect(answer).toEqual({ added: [one], alreadyMembers: [], notAdded: [] });
    expect(await rowsOf(groupId)).toHaveLength(1);
  });

  it('finds no group for an id of another organisation, and writes nothing', async () => {
    const theirs = await seedGroup(t.db, orgB);
    const [mine, their] = [await person(), await person(orgB)];

    expect(await addGroupMembers(t.db, orgA, theirs, [mine, their])).toBeUndefined();
    expect(await rowsOf(theirs)).toEqual([]);
  });

  it('finds no group for an id nobody has', async () => {
    const one = await person();
    expect(await addGroupMembers(t.db, orgA, crypto.randomUUID(), [one])).toBeUndefined();
  });

  it('adds hand-picked people to a group a sync owns', async () => {
    const groupId = await seedGroup(t.db, orgA, { source: 'directory', sourceId: 'd-9' });
    const one = await person();
    expect((await addGroupMembers(t.db, orgA, groupId, [one]))?.added).toEqual([one]);
  });

  it('adds 500 people in one statement', async () => {
    const [groupId, pool] = [await seedGroup(t.db, orgA), await seedGroup(t.db, orgA)];
    await seedManyMembers(t.db, orgA, pool, 500);
    const ids = (await rowsOf(pool)).map((row) => row.userId);
    t.reset();

    const answer = await addGroupMembers(t.db, orgA, groupId, ids);

    expect(t.statements()).toHaveLength(1);
    expect(answer?.added).toHaveLength(500);
    expect((await findGroup(t.db, orgA, groupId))?.memberCount).toBe(500);
  });
});

describe('removing people from a group', () => {
  it('deletes the hand membership and answers them as removed', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const [one, stays] = [await person(), await person()];
    await hold(groupId, one);
    await hold(groupId, stays);

    const answer = await removeGroupMembers(t.db, orgA, groupId, [one]);

    expect(answer).toEqual({ removed: [one], stillMembers: [], notMembers: [] });
    expect(await rowsOf(groupId)).toEqual([{ userId: stays, source: 'manual' }]);
  });

  it('changes nothing the second time and says they are not members', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const one = await person();
    await hold(groupId, one);
    await removeGroupMembers(t.db, orgA, groupId, [one]);

    const again = await removeGroupMembers(t.db, orgA, groupId, [one]);

    expect(again).toEqual({ removed: [], stillMembers: [], notMembers: [one] });
  });

  it('removes only the hand membership of a person a rule also holds, and says who still holds them', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const one = await person();
    await hold(groupId, one);
    await hold(groupId, one, RULE);

    const answer = await removeGroupMembers(t.db, orgA, groupId, [one]);

    expect(answer).toEqual({
      removed: [],
      stillMembers: [{ personId: one, sources: ['rule'] }],
      notMembers: [],
    });
    expect(await sourcesOf(groupId, one)).toEqual(['rule']);
  });

  it('leaves a person only a rule or a sync holds, and names each holder once', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const one = await person();
    await hold(groupId, one, RULE);
    await hold(groupId, one, { source: 'rule', sourceId: 'r-2' });
    await hold(groupId, one, SYNC);

    const answer = await removeGroupMembers(t.db, orgA, groupId, [one]);

    expect(answer?.stillMembers).toEqual([{ personId: one, sources: ['directory', 'rule'] }]);
    expect(await rowsOf(groupId, one)).toHaveLength(3);
  });

  it('says not a member of an id nobody has and of a person from another organisation', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const [outsider, nobody] = [await person(orgB), crypto.randomUUID()];

    const answer = await removeGroupMembers(t.db, orgA, groupId, [outsider, nobody]);

    expect(answer).toEqual({ removed: [], stillMembers: [], notMembers: [outsider, nobody] });
  });

  it('removes a deactivated member', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const gone = await person(orgA, GONE);
    await hold(groupId, gone);
    expect((await removeGroupMembers(t.db, orgA, groupId, [gone]))?.removed).toEqual([gone]);
  });

  it('leaves the person in their other groups', async () => {
    const [first, second] = [await seedGroup(t.db, orgA), await seedGroup(t.db, orgA)];
    const one = await person();
    await hold(first, one);
    await hold(second, one);

    await removeGroupMembers(t.db, orgA, first, [one]);

    expect(await sourcesOf(second, one)).toEqual(['manual']);
  });

  it('finds no group for an id of another organisation, and removes nothing', async () => {
    const theirs = await seedGroup(t.db, orgB);
    const their = await person(orgB);
    await hold(theirs, their, undefined, orgB);

    expect(await removeGroupMembers(t.db, orgA, theirs, [their])).toBeUndefined();
    expect(await sourcesOf(theirs, their)).toEqual(['manual']);
  });

  it('removes 500 people in one statement', async () => {
    const groupId = await seedGroup(t.db, orgA);
    await seedManyMembers(t.db, orgA, groupId, 500);
    const ids = (await rowsOf(groupId)).map((row) => row.userId);
    t.reset();

    const answer = await removeGroupMembers(t.db, orgA, groupId, ids);

    expect(t.statements()).toHaveLength(1);
    expect(answer?.removed).toHaveLength(500);
    expect((await findGroup(t.db, orgA, groupId))?.memberCount).toBe(0);
  });
});

describe('listing the members of a group', () => {
  let org: string;
  let groupId: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    groupId = await seedGroup(t.db, org);
    const people = [
      ['zed', { displayName: 'Zed', email: 'first@example.test' }],
      ['ada', { displayName: 'ada lovelace', email: 'countess@example.test' }],
      ['bob', { displayName: 'Bob 50%', email: 'bob_b@example.test' }],
      ['nameless', { displayName: null, email: 'mina@example.test' }],
      ['gone', { displayName: 'Carol', email: 'carol@example.test', ...GONE }],
    ] as const;
    for (const [key, overrides] of people) {
      ids[key] = await seedPerson(t.db, org, overrides);
      await seedMember(t.db, { organisationId: org, groupId, userId: ids[key] });
    }
    await seedMember(t.db, { organisationId: org, groupId, userId: ids.ada }, RULE);
    await seedMember(
      t.db,
      { organisationId: org, groupId, userId: ids.ada },
      { source: 'rule', sourceId: 'r-2' },
    );
    ids.bystander = await seedPerson(t.db, org, { displayName: 'Not a member' });
  });

  const shown = async (search?: string) =>
    ((await listGroupMembers(t.db, org, groupId, { limit: 100, search }))?.members ?? []).map(
      (member) => member.displayName ?? member.email,
    );

  it('orders by name ignoring case, by email for a person with no name', async () => {
    expect(await shown()).toEqual(['ada lovelace', 'Bob 50%', 'Carol', 'mina@example.test', 'Zed']);
  });

  it('shows each person once, with each kind of holder once and when they were first added', async () => {
    const page = await listGroupMembers(t.db, org, groupId, { limit: 100 });
    const ada = page?.members.find((member) => member.id === ids.ada);
    expect(ada).toMatchObject({
      email: 'countess@example.test',
      status: 'invited',
      sources: ['manual', 'rule'],
    });
    expect(ada?.addedAt).toBeInstanceOf(Date);
  });

  it('shows a deactivated member, marked as such', async () => {
    const page = await listGroupMembers(t.db, org, groupId, { limit: 100 });
    const gone = page?.members.find((member) => member.id === ids.gone);
    expect(gone?.status).toBe('deactivated');
  });

  it('lists as many people as the group counts', async () => {
    const group = await findGroup(t.db, org, groupId);
    expect(await everyMember(org, groupId, 2)).toHaveLength(group?.memberCount ?? -1);
    expect(group?.memberCount).toBe(5);
  });

  it('walks every member once, page by page', async () => {
    const walked = (await everyMember(org, groupId, 2)).map((member) => member.id);
    expect(walked).toEqual([ids.ada, ids.bob, ids.gone, ids.nameless, ids.zed]);
  });

  it('hands out no next position on the last page', async () => {
    expect((await listGroupMembers(t.db, org, groupId, { limit: 5 }))?.next).toBeNull();
  });

  it('finds a few letters anywhere in a name or an email, ignoring case', async () => {
    expect(await shown('LOVE')).toEqual(['ada lovelace']);
    expect(await shown('first@')).toEqual(['Zed']);
    expect(await shown('mina')).toEqual(['mina@example.test']);
  });

  it('looks for % and _ as they are typed', async () => {
    expect(await shown('50%')).toEqual(['Bob 50%']);
    expect(await shown('b_b')).toEqual(['Bob 50%']);
    expect(await shown('%')).toEqual(['Bob 50%']);
  });

  it('never shows a person of the organisation who is not in the group', async () => {
    expect(await shown('Not a member')).toEqual([]);
  });

  it('starts after a position whoever made it up, and still shows only members', async () => {
    const page = await listGroupMembers(t.db, org, groupId, {
      limit: 100,
      after: { sortName: 'c', id: ids.bystander },
    });
    expect(page?.members.map((member) => member.id)).toEqual([ids.gone, ids.nameless, ids.zed]);
  });

  it('finds no group for an id of another organisation', async () => {
    expect(await listGroupMembers(t.db, orgA, groupId, { limit: 100 })).toBeUndefined();
  });

  it('answers an empty page for a group with nobody in it', async () => {
    const empty = await seedGroup(t.db, org);
    expect(await listGroupMembers(t.db, org, empty, { limit: 100 })).toEqual({
      members: [],
      next: null,
    });
  });
});

describe('where a person stands in a member list', () => {
  it('is the sort key the database gives their name, and their id', async () => {
    const id = await person(orgA, { displayName: 'Émile ZOLA' });
    expect(await memberListPosition(t.db, orgA, id)).toEqual({ sortName: 'émile zola', id });
  });

  it('is by email for a person with no name', async () => {
    const id = await person(orgA, { displayName: null, email: 'stand.here@example.test' });
    expect((await memberListPosition(t.db, orgA, id))?.sortName).toBe('stand.here@example.test');
  });

  it('is nothing for a person of another organisation, or an id nobody has', async () => {
    expect(await memberListPosition(t.db, orgA, await person(orgB))).toBeUndefined();
    expect(await memberListPosition(t.db, orgA, crypto.randomUUID())).toBeUndefined();
  });
});

describe('members who share a name', () => {
  it('are each shown once when every page ends between two of them', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const twins: string[] = [];
    for (let n = 0; n < 3; n++) {
      twins.push(await person(orgA, { displayName: 'John Smith' }));
      await hold(groupId, twins[n]);
    }

    const walked = (await everyMember(orgA, groupId, 1)).map((member) => member.id);

    expect(walked).toEqual([...twins].sort());
  });
});

describe('a list of no people', () => {
  it('changes nothing in a group, and finds no group for an id of another organisation', async () => {
    const groupId = await seedGroup(t.db, orgA);
    expect(await addGroupMembers(t.db, orgA, groupId, [])).toEqual({
      added: [],
      alreadyMembers: [],
      notAdded: [],
    });
    expect(await removeGroupMembers(t.db, orgA, groupId, [])).toEqual({
      removed: [],
      stillMembers: [],
      notMembers: [],
    });
    expect(await addGroupMembers(t.db, orgB, groupId, [])).toBeUndefined();
    expect(await removeGroupMembers(t.db, orgB, groupId, [])).toBeUndefined();
  });
});

describe('listing the groups a person is in', () => {
  let org: string;
  let one: string;

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    one = await seedPerson(t.db, org);
    for (const name of ['Wardens', 'first aiders', 'Mentors']) {
      const groupId = await seedGroup(t.db, org, { name });
      await seedMember(t.db, { organisationId: org, groupId, userId: one });
      if (name === 'Mentors') {
        await seedMember(t.db, { organisationId: org, groupId, userId: one }, RULE);
      }
    }
    await seedGroup(t.db, org, { name: 'Not theirs' });
  });

  it('lists each group once by name, with who holds the person there', async () => {
    const page = await listGroupsOfPerson(t.db, org, one, { limit: 100 });
    expect(page?.groups.map((g) => [g.name, g.sources])).toEqual([
      ['first aiders', ['manual']],
      ['Mentors', ['manual', 'rule']],
      ['Wardens', ['manual']],
    ]);
    expect(page?.groups[0].addedAt).toBeInstanceOf(Date);
    expect(page?.next).toBeNull();
  });

  it('walks them page by page', async () => {
    const first = await listGroupsOfPerson(t.db, org, one, { limit: 2 });
    const rest = await listGroupsOfPerson(t.db, org, one, {
      limit: 2,
      after: first?.next ?? undefined,
    });
    expect(first?.groups.map((g) => g.name)).toEqual(['first aiders', 'Mentors']);
    expect(rest?.groups.map((g) => g.name)).toEqual(['Wardens']);
    expect(rest?.next).toBeNull();
  });

  it('answers an empty page for a person in no group', async () => {
    const loner = await seedPerson(t.db, org);
    expect(await listGroupsOfPerson(t.db, org, loner, { limit: 100 })).toEqual({
      groups: [],
      next: null,
    });
  });

  it('lists the groups of a deactivated person', async () => {
    const gone = await seedPerson(t.db, org, GONE);
    const groupId = await seedGroup(t.db, org, { name: 'Kept' });
    await seedMember(t.db, { organisationId: org, groupId, userId: gone });
    const page = await listGroupsOfPerson(t.db, org, gone, { limit: 100 });
    expect(page?.groups.map((g) => g.name)).toEqual(['Kept']);
  });

  it('finds no person for an id of another organisation, or one nobody has', async () => {
    expect(await listGroupsOfPerson(t.db, orgA, one, { limit: 100 })).toBeUndefined();
    expect(
      await listGroupsOfPerson(t.db, org, crypto.randomUUID(), { limit: 100 }),
    ).toBeUndefined();
  });
});

describe('a person who is deactivated after joining', () => {
  it('stays a member, listed and counted', async () => {
    const groupId = await seedGroup(t.db, orgA);
    const one = await person(orgA, { status: 'active' });
    await addGroupMembers(t.db, orgA, groupId, [one]);

    await t.db.update(users).set(GONE).where(eq(users.id, one));

    const page = await listGroupMembers(t.db, orgA, groupId, { limit: 100 });
    expect(page?.members.map((member) => member.status)).toEqual(['deactivated']);
    expect((await findGroup(t.db, orgA, groupId))?.memberCount).toBe(1);
  });
});
