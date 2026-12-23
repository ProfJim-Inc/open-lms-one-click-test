import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ErrorBody,
  GroupMembersAdded,
  GroupMembersPage,
  GroupMembersRemoved,
  GroupsOfPersonPage,
  type Group,
} from '@open-lms/contracts';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import {
  as,
  caller,
  deactivated,
  errorOf,
  hold,
  membershipsOf,
  seedGroup,
  type Writer,
} from '../../__tests__/groups.js';
import { type Principal } from '../../auth/principal.js';

const RULE: Writer = { source: 'rule', sourceId: 'r-1' };

let t: OpenTestDb;
let orgA: string;
let orgB: string;
let admin: Principal;
let reader: Principal;

beforeAll(async () => {
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
  admin = caller(orgA, 'admin');
  reader = caller(orgA, 'manager');
});

afterAll(async () => {
  await t.close();
});

const person = (organisationId = orgA) => seedPerson(t.db, organisationId);
const add = (groupId: string, personIds: unknown) =>
  as(t, admin).post(`/groups/${groupId}/members/add`).send({ personIds });
const remove = (groupId: string, personIds: unknown) =>
  as(t, admin).post(`/groups/${groupId}/members/remove`).send({ personIds });
const many = (count: number) => Array.from({ length: count }, () => crypto.randomUUID());

describe('POST /groups/:id/members/add', () => {
  it('adds the people by hand and says so of each', async () => {
    const groupId = await seedGroup(t, orgA);
    const [one, two] = [await person(), await person()];

    const res = await add(groupId, [one, two]);

    expect(res.status).toBe(200);
    expect(GroupMembersAdded.parse(res.body)).toEqual({
      added: [one, two],
      alreadyMembers: [],
      notAdded: [],
    });
    expect(await membershipsOf(t, groupId)).toEqual([`${one} manual`, `${two} manual`].sort());
  });

  it('can be sent twice: the second answer says they were already members', async () => {
    const groupId = await seedGroup(t, orgA);
    const one = await person();
    await add(groupId, [one]);

    const res = await add(groupId, [one]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ added: [], alreadyMembers: [one], notAdded: [] });
    expect(await membershipsOf(t, groupId)).toHaveLength(1);
  });

  it('adds none of a person from another organisation and says only what it says of an id nobody has', async () => {
    const groupId = await seedGroup(t, orgA);
    const [mine, theirs, nobody] = [await person(), await person(orgB), crypto.randomUUID()];

    const res = await add(groupId, [theirs, mine, nobody]);

    expect(res.body).toEqual({
      added: [mine],
      alreadyMembers: [],
      notAdded: [
        { personId: theirs, reason: 'not_found' },
        { personId: nobody, reason: 'not_found' },
      ],
    });
    expect(await membershipsOf(t, groupId)).toEqual([`${mine} manual`]);
    expect(JSON.stringify(res.body)).not.toContain('example.test');
  });

  it('does not add a deactivated person, and says why', async () => {
    const groupId = await seedGroup(t, orgA);
    const gone = await deactivated(t, orgA);

    const res = await add(groupId, [gone]);

    expect(res.body).toEqual({
      added: [],
      alreadyMembers: [],
      notAdded: [{ personId: gone, reason: 'deactivated' }],
    });
    expect(await membershipsOf(t, groupId)).toEqual([]);
  });

  it('takes an id given twice or in capitals as one person', async () => {
    const groupId = await seedGroup(t, orgA);
    const one = await person();
    const res = await add(groupId, [one.toUpperCase(), one]);
    expect(res.body).toEqual({ added: [one], alreadyMembers: [], notAdded: [] });
  });

  it('adds hand-picked people to a group a sync owns', async () => {
    const groupId = await seedGroup(t, orgA, { source: 'directory', sourceId: 'm1' });
    const one = await person();
    expect((await add(groupId, [one])).body).toMatchObject({ added: [one] });
  });

  it('takes 500 people in one request', async () => {
    const groupId = await seedGroup(t, orgA);
    const res = await add(groupId, many(500));
    expect(res.status).toBe(200);
    expect((res.body as GroupMembersAdded).notAdded).toHaveLength(500);
  });

  it.each([
    ['501 people', many(501)],
    ['nobody', []],
    ['something that is not an id', ['everyone']],
    ['one id instead of a list', '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a09'],
  ])('refuses %s with 400', async (_, personIds) => {
    const res = await add(await seedGroup(t, orgA), personIds);
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.code).toBe('validation_failed');
  });

  it('refuses a field it does not know with 400', async () => {
    const groupId = await seedGroup(t, orgA);
    const res = await as(t, admin)
      .post(`/groups/${groupId}/members/add`)
      .send({ personIds: [await person()], source: 'rule' });
    expect(res.status).toBe(400);
  });

  it('writes nothing to a group of another organisation', async () => {
    const theirs = await seedGroup(t, orgB);
    const res = await add(theirs, [await person(), await person(orgB)]);
    expect(res.status).toBe(404);
    expect(await membershipsOf(t, theirs)).toEqual([]);
  });
});

describe('POST /groups/:id/members/remove', () => {
  it('removes what was added by hand and says so of each', async () => {
    const groupId = await seedGroup(t, orgA);
    const [one, stays] = [await person(), await person()];
    await add(groupId, [one, stays]);

    const res = await remove(groupId, [one]);

    expect(res.status).toBe(200);
    expect(GroupMembersRemoved.parse(res.body)).toEqual({
      removed: [one],
      stillMembers: [],
      notMembers: [],
    });
    expect(await membershipsOf(t, groupId)).toEqual([`${stays} manual`]);
  });

  it('can be sent twice: the second answer says they are not members', async () => {
    const groupId = await seedGroup(t, orgA);
    const one = await person();
    await add(groupId, [one]);
    await remove(groupId, [one]);

    const res = await remove(groupId, [one]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ removed: [], stillMembers: [], notMembers: [one] });
  });

  it('leaves what a rule wrote and names who still holds the person', async () => {
    const groupId = await seedGroup(t, orgA);
    const one = await person();
    await hold(t, { organisationId: orgA, groupId, userId: one });
    await hold(t, { organisationId: orgA, groupId, userId: one }, RULE);

    const res = await remove(groupId, [one]);

    expect(res.body).toEqual({
      removed: [],
      stillMembers: [{ personId: one, sources: ['rule'] }],
      notMembers: [],
    });
    expect(await membershipsOf(t, groupId)).toEqual([`${one} rule`]);
  });

  it('removes its own member from a mixed list and says the same of a person from another organisation and of an id nobody has', async () => {
    const groupId = await seedGroup(t, orgA);
    const [own, theirs, nobody] = [await person(), await person(orgB), crypto.randomUUID()];
    await hold(t, { organisationId: orgA, groupId, userId: own });

    const res = await remove(groupId, [theirs, own, nobody]);

    expect(res.body).toEqual({ removed: [own], stillMembers: [], notMembers: [theirs, nobody] });
    expect(await membershipsOf(t, groupId)).toEqual([]);
  });

  it('removes nothing from a group of another organisation', async () => {
    const theirs = await seedGroup(t, orgB);
    const their = await person(orgB);
    await hold(t, { organisationId: orgB, groupId: theirs, userId: their });

    const res = await remove(theirs, [their]);

    expect(res.status).toBe(404);
    expect(await membershipsOf(t, theirs)).toEqual([`${their} manual`]);
  });

  it('refuses 501 people with 400', async () => {
    expect((await remove(await seedGroup(t, orgA), many(501))).status).toBe(400);
  });
});

describe('GET /groups/:id/members', () => {
  let org: string;
  let boss: Principal;
  let groupId: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    boss = caller(org, 'manager');
    groupId = await seedGroup(t, org);
    ids.zed = await seedPerson(t.db, org, { displayName: 'Zed', email: 'first@example.test' });
    ids.ada = await seedPerson(t.db, org, { displayName: 'ada', email: 'countess@example.test' });
    ids.nameless = await seedPerson(t.db, org, { displayName: null, email: 'mina@example.test' });
    ids.gone = await seedPerson(t.db, org, {
      displayName: 'Carol',
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    for (const userId of Object.values(ids)) {
      await hold(t, { organisationId: org, groupId, userId });
    }
    await hold(t, { organisationId: org, groupId, userId: ids.ada }, RULE);
    await seedPerson(t.db, org, { displayName: 'Bystander' });
  });

  const members = async (query = '') => {
    const res = await as(t, boss).get(`/groups/${groupId}/members${query}`);
    return GroupMembersPage.parse(res.body);
  };
  const idsOf = (page: GroupMembersPage) => page.items.map((member) => member.id);

  it('lists the members by name, each once, with status and who holds them', async () => {
    const res = await as(t, boss).get(`/groups/${groupId}/members`);
    expect(res.status).toBe(200);
    const page = GroupMembersPage.parse(res.body);
    expect(page).toEqual(res.body);
    expect(page.items.map((m) => [m.displayName ?? m.email, m.status, m.sources])).toEqual([
      ['ada', 'invited', ['manual', 'rule']],
      ['Carol', 'deactivated', ['manual']],
      ['mina@example.test', 'invited', ['manual']],
      ['Zed', 'invited', ['manual']],
    ]);
  });

  it('lists as many people as the group says it has', async () => {
    const group = (await as(t, boss).get(`/groups/${groupId}`)).body as Group;
    expect((await members('?limit=100')).items).toHaveLength(group.memberCount);
    expect(group.memberCount).toBe(4);
  });

  it('walks every member once with the cursor it hands out', async () => {
    const first = await members('?limit=3');
    const rest = await members(`?limit=3&cursor=${first.nextCursor}`);
    expect([...idsOf(first), ...idsOf(rest)]).toEqual([ids.ada, ids.gone, ids.nameless, ids.zed]);
    expect(rest.nextCursor).toBeNull();
  });

  it('hands out a cursor with no name and no email in it', async () => {
    const page = await members('?limit=3');
    const held = Buffer.from(page.nextCursor ?? '', 'base64url').toString('utf8');
    expect(idsOf(page).at(-1)).toBe(ids.nameless);
    expect(held).toBe(JSON.stringify([ids.nameless]));
    expect(held).not.toContain('mina');
  });

  it('walks past people who share a name, one a page', async () => {
    const twinsGroup = await seedGroup(t, org);
    const twins: string[] = [];
    for (let n = 0; n < 3; n++) {
      twins.push(await seedPerson(t.db, org, { displayName: 'John Smith' }));
      await hold(t, { organisationId: org, groupId: twinsGroup, userId: twins[n] });
    }
    const walked: string[] = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const res = await as(t, boss).get(
        `/groups/${twinsGroup}/members?limit=1${cursor && `&cursor=${cursor}`}`,
      );
      const page = GroupMembersPage.parse(res.body);
      walked.push(...idsOf(page));
      cursor = page.nextCursor;
    }
    expect(walked).toEqual([...twins].sort());
  });

  it('walks past a person whose name is longer than any cursor', async () => {
    const longGroup = await seedGroup(t, org);
    const long = await seedPerson(t.db, org, { displayName: `A${'a'.repeat(5000)}` });
    const last = await seedPerson(t.db, org, { displayName: 'B' });
    for (const userId of [long, last]) {
      await hold(t, { organisationId: org, groupId: longGroup, userId });
    }
    const first = GroupMembersPage.parse(
      (await as(t, boss).get(`/groups/${longGroup}/members?limit=1`)).body,
    );
    const rest = await as(t, boss).get(
      `/groups/${longGroup}/members?limit=1&cursor=${first.nextCursor}`,
    );
    expect(idsOf(first)).toEqual([long]);
    expect(rest.status).toBe(200);
    expect(idsOf(GroupMembersPage.parse(rest.body))).toEqual([last]);
  });

  it('starts after a person who has since left the group', async () => {
    const leftGroup = await seedGroup(t, org);
    const left = await seedPerson(t.db, org, { displayName: 'Left' });
    const stays = await seedPerson(t.db, org, { displayName: 'Stays' });
    await hold(t, { organisationId: org, groupId: leftGroup, userId: stays });
    const cursor = Buffer.from(JSON.stringify([left])).toString('base64url');

    const res = await as(t, boss).get(`/groups/${leftGroup}/members?cursor=${cursor}`);

    expect(idsOf(GroupMembersPage.parse(res.body))).toEqual([stays]);
  });

  it('refuses a cursor of a person of another organisation like one of nobody, with 400', async () => {
    const cursorOf = (id: string) => Buffer.from(JSON.stringify([id])).toString('base64url');
    const path = `/groups/${groupId}/members?cursor=`;
    const foreign = await as(t, boss).get(path + cursorOf(await person(orgB)));
    const nobody = await as(t, boss).get(path + cursorOf(crypto.randomUUID()));

    expect(foreign.status).toBe(400);
    expect(errorOf(foreign)).toEqual(errorOf(nobody));
    expect(ErrorBody.parse(foreign.body).error.details).toEqual([
      { path: 'query.cursor', message: 'This cursor no longer points into the list' },
    ]);
  });

  it('finds letters anywhere in a name or an email', async () => {
    expect(idsOf(await members('?q=ED'))).toEqual([ids.zed]);
    expect(idsOf(await members('?q=countess'))).toEqual([ids.ada]);
  });

  it('never shows a person who is not in the group', async () => {
    expect(idsOf(await members('?q=Bystander'))).toEqual([]);
  });

  it.each([
    ['a made-up cursor', 'cursor=abc'],
    ['more than 100 rows', 'limit=101'],
    ['a NUL in the search', 'q=%00'],
  ])('refuses %s with 400', async (_, query) => {
    const res = await as(t, boss).get(`/groups/${groupId}/members?${query}`);
    expect(res.status).toBe(400);
  });
});

describe('GET /people/:id/groups', () => {
  it('lists the groups the person is in by name, with who holds them there', async () => {
    const one = await person();
    for (const name of ['Wardens of one', 'first aiders of one']) {
      const groupId = await seedGroup(t, orgA, { name });
      await hold(t, { organisationId: orgA, groupId, userId: one });
    }
    await seedGroup(t, orgA, { name: 'Not of one' });

    const res = await as(t, reader).get(`/people/${one}/groups`);

    expect(res.status).toBe(200);
    const page = GroupsOfPersonPage.parse(res.body);
    expect(page).toEqual(res.body);
    expect(page.items.map((g) => [g.name, g.sources])).toEqual([
      ['first aiders of one', ['manual']],
      ['Wardens of one', ['manual']],
    ]);
    expect(page.nextCursor).toBeNull();
  });

  it('walks them with the cursor it hands out', async () => {
    const one = await person();
    for (const name of ['P1', 'P2', 'P3']) {
      const groupId = await seedGroup(t, orgA, { name });
      await hold(t, { organisationId: orgA, groupId, userId: one });
    }
    const first = GroupsOfPersonPage.parse(
      (await as(t, reader).get(`/people/${one}/groups?limit=2`)).body,
    );
    const rest = GroupsOfPersonPage.parse(
      (await as(t, reader).get(`/people/${one}/groups?limit=2&cursor=${first.nextCursor}`)).body,
    );
    expect([...first.items, ...rest.items].map((g) => g.name)).toEqual(['P1', 'P2', 'P3']);
  });

  it('answers an empty page for a person in no group', async () => {
    const res = await as(t, reader).get(`/people/${await person()}/groups`);
    expect(res.body).toEqual({ items: [], nextCursor: null });
  });

  it('refuses a made-up cursor with 400', async () => {
    const res = await as(t, reader).get(`/people/${await person()}/groups?cursor=abc`);
    expect(res.status).toBe(400);
  });
});
