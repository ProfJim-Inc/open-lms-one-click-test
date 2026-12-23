import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, Group, GroupsPage } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import {
  as,
  caller,
  errorOf,
  groupRow,
  groupsApp,
  hold,
  membershipsOf,
  runSql,
  seedGroup,
} from '../../__tests__/groups.js';
import { signedInAs, testApp } from '../../__tests__/test-app.js';
import { type Principal } from '../../auth/principal.js';
import { registerGroupRoutes } from '../groups.js';

let t: OpenTestDb;
let orgA: string;
let orgB: string;
let admin: Principal;
let reader: Principal;
let learner: Principal;
let otherAdmin: Principal;

beforeAll(async () => {
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
  admin = caller(orgA, 'admin');
  reader = caller(orgA, 'manager');
  learner = caller(orgA);
  otherAdmin = caller(orgB, 'admin');
});

afterAll(async () => {
  await t.close();
});

const ROUTES = [
  { method: 'get', path: '/groups', access: 'people.read' },
  { method: 'get', path: '/groups/:id', access: 'people.read' },
  { method: 'post', path: '/groups', access: 'people.manage' },
  { method: 'patch', path: '/groups/:id', access: 'people.manage' },
  { method: 'delete', path: '/groups/:id', access: 'people.manage' },
  { method: 'get', path: '/groups/:id/members', access: 'people.read' },
  { method: 'get', path: '/people/:id/groups', access: 'people.read' },
  { method: 'post', path: '/groups/:id/members/add', access: 'people.manage' },
  { method: 'post', path: '/groups/:id/members/remove', access: 'people.manage' },
] as const;
type Route = (typeof ROUTES)[number];
const CHANGES = ROUTES.filter((route) => route.access === 'people.manage');
const WITH_ID = ROUTES.filter((route) => route.path.includes(':id'));
const SOMEONE = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a09';

// A request to the route that would be let through and found valid, for the given id.
function call(principal: Principal, route: Route, id: string) {
  const sent = as(t, principal)[route.method](route.path.replace(':id', id));
  if (route.method === 'get' || route.method === 'delete') {
    return sent;
  }
  return sent.send(route.path.endsWith('/groups') ? { name: `Made ${id}` } : bodyFor(route));
}
const bodyFor = (route: Route) =>
  route.method === 'patch' ? { description: 'changed' } : { personIds: [SOMEONE] };

describe('who may call the group routes', () => {
  it('is declared on every route: reading needs people.read, changing needs people.manage', () => {
    const declared = groupsApp(t, admin).api.routes;
    expect(declared).toEqual(expect.arrayContaining(ROUTES.map((route) => ({ ...route }))));
    expect(declared).toHaveLength(ROUTES.length);
  });

  it.each(ROUTES)('$method $path turns away a person with no role', async (route) => {
    const res = await call(learner, route, await seedGroup(t, orgA));
    expect(res.status).toBe(403);
    expect(ErrorBody.parse(res.body).error.code).toBe('forbidden');
  });

  it.each(CHANGES)('$method $path turns away a person who may only read', async (route) => {
    const groupId = await seedGroup(t, orgA, { name: `Read only ${route.method} ${route.path}` });
    const before = await groupRow(t, groupId);

    const res = await call(reader, route, groupId);

    expect(res.status).toBe(403);
    expect(await groupRow(t, groupId)).toEqual(before);
    expect(await membershipsOf(t, groupId)).toEqual([]);
  });

  it('turns away before reading the body, so a refused caller learns nothing from it', async () => {
    const res = await as(t, reader).post('/groups').send({ name: '' });
    expect(res.status).toBe(403);
  });
});

describe('an id from another organisation', () => {
  // The id is a group of the other organisation, or a person of it where the route takes a person.
  const theirs = async (route: Route) =>
    route.path.startsWith('/people') ? seedPerson(t.db, orgB) : seedGroup(t, orgB);

  it.each(WITH_ID)('$method $path answers 404, the same as an id nobody has', async (route) => {
    const foreign = await call(admin, route, await theirs(route));
    const unknown = await call(admin, route, crypto.randomUUID());

    expect(foreign.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(errorOf(foreign)).toEqual(errorOf(unknown));
    expect(ErrorBody.parse(foreign.body).error.code).toBe('not_found');
  });

  it.each(WITH_ID)('$method $path is found by its own organisation', async (route) => {
    const res = await call(otherAdmin, route, await theirs(route));
    expect(res.status).toBeLessThan(300);
  });

  it.each(WITH_ID)('$method $path refuses an id that is not one', async (route) => {
    const res = await call(admin, route, 'not-an-id');
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.code).toBe('validation_failed');
  });
});

describe('GET /groups', () => {
  let org: string;
  let boss: Principal;

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    boss = caller(org, 'manager');
    for (const name of ['delta', 'Alpha', 'charlie', 'Bravo', 'echo']) {
      await seedGroup(t, org, { name });
    }
    const person = await seedPerson(t.db, org);
    const [alpha] = (await as(t, boss).get('/groups')).body.items as Group[];
    await hold(t, { organisationId: org, groupId: alpha.id, userId: person });
  });

  const namesOf = (body: GroupsPage) => body.items.map((group) => group.name);

  it('lists the organisation’s groups by name, each with its member count', async () => {
    const res = await as(t, boss).get('/groups');
    expect(res.status).toBe(200);
    const page = GroupsPage.parse(res.body);
    expect(page).toEqual(res.body);
    expect(page.items.map((g) => [g.name, g.memberCount])).toEqual([
      ['Alpha', 1],
      ['Bravo', 0],
      ['charlie', 0],
      ['delta', 0],
      ['echo', 0],
    ]);
    expect(page.nextCursor).toBeNull();
  });

  it('never lists a group of another organisation', async () => {
    await seedGroup(t, orgB, { name: 'Alpha of B' });
    const res = await as(t, boss).get('/groups?limit=100');
    expect(namesOf(res.body as GroupsPage)).not.toContain('Alpha of B');
  });

  it('walks every group once with the cursor it hands out', async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const query: string = cursor === null ? '' : `&cursor=${cursor}`;
      const res = await as(t, boss).get(`/groups?limit=2${query}`);
      const page = GroupsPage.parse(res.body);
      seen.push(...namesOf(page));
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(seen).toEqual(['Alpha', 'Bravo', 'charlie', 'delta', 'echo']);
  });

  it('finds letters anywhere in the name, whatever the case', async () => {
    const res = await as(t, boss).get('/groups?q=RAV');
    expect(namesOf(res.body as GroupsPage)).toEqual(['Bravo']);
  });

  it('shows only own groups when the cursor was handed to another organisation', async () => {
    await seedGroup(t, orgB, { name: 'Cz of B' });
    await seedGroup(t, orgB, { name: 'Zulu of B' });
    const theirs = await as(t, otherAdmin).get('/groups?limit=1&q=z');
    const cursor = (theirs.body as GroupsPage).nextCursor;

    const res = await as(t, boss).get(`/groups?cursor=${cursor}`);

    expect(cursor).not.toBeNull();
    expect(res.status).toBe(200);
    expect(namesOf(res.body as GroupsPage)).toEqual(['delta', 'echo']);
  });

  it.each([
    ['a made-up cursor', 'cursor=abc'],
    [
      'a cursor with a NUL in it',
      `cursor=${Buffer.from('["a\\u0000","x"]').toString('base64url')}`,
    ],
    ['more than 100 rows', 'limit=101'],
    ['no rows', 'limit=0'],
    ['a NUL in the search', 'q=a%00b'],
    ['a search longer than 100 characters', `q=${'s'.repeat(101)}`],
  ])('refuses %s with 400', async (_, query) => {
    const res = await as(t, boss).get(`/groups?${query}`);
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.code).toBe('validation_failed');
  });
});

describe('GET /groups/:id', () => {
  it('answers the group in its shape, with nothing else', async () => {
    const id = await seedGroup(t, orgA, { name: 'Shape', description: 'said', sourceId: null });
    const res = await as(t, reader).get(`/groups/${id}`);
    expect(res.status).toBe(200);
    expect(Group.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({ id, name: 'Shape', description: 'said', memberCount: 0 });
    expect(Object.keys(res.body as object)).not.toContain('organisationId');
  });

  it('reads an id typed in capitals', async () => {
    const id = await seedGroup(t, orgA);
    expect((await as(t, reader).get(`/groups/${id.toUpperCase()}`)).status).toBe(200);
  });
});

describe('POST /groups', () => {
  it('makes the group and answers it with 201', async () => {
    const res = await as(t, admin).post('/groups').send({ name: 'Mentors', description: 'Year 1' });
    expect(res.status).toBe(201);
    expect(Group.parse(res.body)).toMatchObject({
      name: 'Mentors',
      description: 'Year 1',
      source: 'manual',
      memberCount: 0,
    });
    expect(await groupRow(t, (res.body as Group).id)).toMatchObject({ organisationId: orgA });
  });

  it('stores the name trimmed, with single spaces', async () => {
    const res = await as(t, admin).post('/groups').send({ name: '  Fire   wardens \n' });
    expect((res.body as Group).name).toBe('Fire wardens');
  });

  it('answers 409 conflict for a name the organisation already uses, whatever the case', async () => {
    await as(t, admin).post('/groups').send({ name: 'First aiders' });
    const res = await as(t, admin).post('/groups').send({ name: 'FIRST  AIDERS' });
    expect(res.status).toBe(409);
    expect(ErrorBody.parse(res.body).error).toMatchObject({
      code: 'conflict',
      details: [{ path: 'body.name', message: 'Another group has this name' }],
    });
  });

  it('answers 409 to all but one of several creates of one name sent together', async () => {
    const send = () => as(t, admin).post('/groups').send({ name: 'Sent together' });
    const statuses = (await Promise.all([send(), send(), send()])).map((res) => res.status);
    expect(statuses.sort()).toEqual([201, 409, 409]);
  });

  it('takes a name another organisation uses', async () => {
    await as(t, otherAdmin).post('/groups').send({ name: 'Both have it' });
    const res = await as(t, admin).post('/groups').send({ name: 'Both have it' });
    expect(res.status).toBe(201);
  });

  it.each([
    ['no name', {}],
    ['a name of only white space', { name: ' \t ' }],
    ['a name of 201 characters', { name: 'n'.repeat(201) }],
    ['a description of 2001 characters', { name: 'Long', description: 'd'.repeat(2001) }],
    ['a source', { name: 'Sneaky', source: 'directory' }],
    ['an organisation', { name: 'Sneaky', organisationId: SOMEONE }],
  ])('refuses %s with 400 and makes nothing', async (_, body) => {
    const before = (await t.db.select().from(schema.groups)).length;
    const res = await as(t, admin).post('/groups').send(body);
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.code).toBe('validation_failed');
    expect(await t.db.select().from(schema.groups)).toHaveLength(before);
  });
});

describe('PATCH /groups/:id', () => {
  it('renames the group and answers it', async () => {
    const id = await seedGroup(t, orgA);
    const res = await as(t, admin).patch(`/groups/${id}`).send({ name: ' Renamed ' });
    expect(res.status).toBe(200);
    expect(Group.parse(res.body)).toMatchObject({ id, name: 'Renamed' });
  });

  it('clears the description when told null or nothing', async () => {
    const id = await seedGroup(t, orgA, { description: 'old' });
    const res = await as(t, admin).patch(`/groups/${id}`).send({ description: '  ' });
    expect((res.body as Group).description).toBeNull();
    expect((await groupRow(t, id))?.description).toBeNull();
  });

  it('answers 409 conflict for a name another group has', async () => {
    await seedGroup(t, orgA, { name: 'Occupied' });
    const id = await seedGroup(t, orgA);
    const res = await as(t, admin).patch(`/groups/${id}`).send({ name: 'occupied' });
    expect(res.status).toBe(409);
    expect(ErrorBody.parse(res.body).error.details?.[0].path).toBe('body.name');
  });

  it('answers 409 conflict for a group a sync owns, and leaves it', async () => {
    const id = await seedGroup(t, orgA, { name: 'From sync', source: 'directory', sourceId: 'x1' });
    const res = await as(t, admin).patch(`/groups/${id}`).send({ name: 'By hand' });
    expect(res.status).toBe(409);
    expect(ErrorBody.parse(res.body).error.code).toBe('conflict');
    expect((await groupRow(t, id))?.name).toBe('From sync');
  });

  it('leaves a group of another organisation as it was', async () => {
    const id = await seedGroup(t, orgB, { name: 'Untouched' });
    await as(t, admin).patch(`/groups/${id}`).send({ name: 'Taken over' });
    expect((await groupRow(t, id))?.name).toBe('Untouched');
  });

  it.each([
    ['nothing to change', {}],
    ['a blank name', { name: '   ' }],
    ['a source', { name: 'Fine', source: 'manual' }],
  ])('refuses %s with 400', async (_, body) => {
    const id = await seedGroup(t, orgA);
    const res = await as(t, admin).patch(`/groups/${id}`).send(body);
    expect(res.status).toBe(400);
  });
});

describe('DELETE /groups/:id', () => {
  it('removes the group and its memberships and answers 204 with no body', async () => {
    const id = await seedGroup(t, orgA);
    const person = await seedPerson(t.db, orgA);
    await hold(t, { organisationId: orgA, groupId: id, userId: person });

    const res = await as(t, admin).delete(`/groups/${id}`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(await groupRow(t, id)).toBeUndefined();
    expect(await membershipsOf(t, id)).toEqual([]);
  });

  it('leaves a group of another organisation, and its members', async () => {
    const id = await seedGroup(t, orgB);
    const person = await seedPerson(t.db, orgB);
    await hold(t, { organisationId: orgB, groupId: id, userId: person });

    await as(t, admin).delete(`/groups/${id}`);

    expect(await groupRow(t, id)).toBeDefined();
    expect(await membershipsOf(t, id)).toEqual([`${person} manual`]);
  });

  it('answers 409 conflict for a group a sync owns, and leaves it', async () => {
    const id = await seedGroup(t, orgA, { source: 'directory', sourceId: 'x2' });
    const res = await as(t, admin).delete(`/groups/${id}`);
    expect(res.status).toBe(409);
    expect(await groupRow(t, id)).toBeDefined();
  });

  it('answers 409 conflict, not a failure, while another table points at the group', async () => {
    const id = await seedGroup(t, orgA);
    await runSql(
      t,
      `create table uses_group (group_id uuid, organisation_id uuid,
         foreign key (group_id, organisation_id) references groups (id, organisation_id));
       insert into uses_group values ('${id}', '${orgA}');`,
    );

    const res = await as(t, admin).delete(`/groups/${id}`);
    await runSql(t, 'drop table uses_group');

    expect(res.status).toBe(409);
    expect(ErrorBody.parse(res.body).error.message).toContain('still in use');
    expect(await groupRow(t, id)).toBeDefined();
  });
});

describe('when the database fails', () => {
  it('answers 500 with no SQL and no email, and logs neither', async () => {
    const failure = Object.assign(new Error('Failed query: select "email" from "users"'), {
      query: 'select "email" from "users" where email = $1',
      params: ['ada@example.test'],
    });
    const broken = testApp(
      (api) =>
        registerGroupRoutes(api, () => {
          throw failure;
        }),
      signedInAs(admin),
    );

    const res = await request(broken.app).get('/groups');

    expect(res.status).toBe(500);
    expect(ErrorBody.parse(res.body).error.code).toBe('internal');
    const said = JSON.stringify([res.body, broken.logged]);
    expect(said).not.toContain('select');
    expect(said).not.toContain('ada@example.test');
  });
});
