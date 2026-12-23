import { type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ErrorBody,
  Group,
  GroupMembersAdded,
  GroupMembersPage,
  GroupMembersRemoved,
  GroupsOfPersonPage,
  GroupsPage,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { groupRow, membershipsOf, seedGroup } from './groups.js';
import {
  AUDIENCE,
  ISSUER,
  startIdentityProvider,
  type FakeIdentityProvider,
} from './identity-provider.js';
import { createApp } from '../app.js';
import { createAuthenticate } from '../auth/authenticate.js';
import { loadPrincipal } from '../auth/principal.js';
import { createTokenVerifier } from '../auth/token.js';
import { type RouteInfo } from '../http/route.js';

// The whole way through: a token signed by the sign-in server, the real app, the real tables.
describe('the group routes, signed in with a real token', () => {
  let idp: FakeIdentityProvider;
  let t: OpenTestDb;
  let server: Express;
  let org: string;
  let otherOrg: string;
  let ada: string;
  let bob: string;

  const signedIn = async (organisationId: string, subject: string, role?: string) => {
    const id = await seedPerson(t.db, organisationId, { externalId: subject, status: 'active' });
    if (role) {
      await t.db.insert(schema.roleAssignments).values({ organisationId, userId: id, role });
    }
    return id;
  };

  beforeAll(async () => {
    idp = await startIdentityProvider();
    t = await openTestDb();
    org = await seedOrganisation(t.db);
    otherOrg = await seedOrganisation(t.db);
    await signedIn(org, 'admin-subject', 'admin');
    await signedIn(org, 'manager-subject', 'manager');
    await signedIn(org, 'learner-subject');
    await signedIn(otherOrg, 'other-admin-subject', 'admin');
    ada = await seedPerson(t.db, org, { displayName: 'Ada', email: 'ada.l@example.test' });
    bob = await seedPerson(t.db, org, { displayName: 'Bob', email: 'bob.b@example.test' });
    const verify = createTokenVerifier({
      issuer: ISSUER,
      jwksUrl: idp.jwksUrl,
      audience: AUDIENCE,
    });
    const authenticate = createAuthenticate(verify, (claims) => loadPrincipal(t.db, claims));
    server = createApp({ authenticate, db: t.db });
  });

  afterAll(async () => {
    await idp.close();
    await t.close();
  });

  type Method = 'get' | 'post' | 'patch' | 'delete';
  const as = async (subject: string, method: Method, path: string, body?: object) => {
    const token = await idp.token({ sub: subject });
    const agent = request(server);
    const sent = agent[method](path).set('authorization', `Bearer ${token}`);
    return body ? sent.send(body) : sent;
  };
  const admin = (method: Method, path: string, body?: object) =>
    as('admin-subject', method, path, body);
  const manager = (method: Method, path: string) => as('manager-subject', method, path);
  const newGroup = async (name: string) => (await admin('post', '/groups', { name })).body as Group;

  it('POST /groups makes a group in the caller’s organisation', async () => {
    const res = await admin('post', '/groups', { name: 'First aiders', description: 'Floor 2' });
    expect(res.status).toBe(201);
    expect(Group.parse(res.body)).toMatchObject({ name: 'First aiders', memberCount: 0 });
    expect(await groupRow(t, (res.body as Group).id)).toMatchObject({
      organisationId: org,
      source: 'manual',
    });
  });

  it('GET /groups lists them to a manager, who may read', async () => {
    await newGroup('Listed');
    const res = await manager('get', '/groups?q=listed');
    expect(res.status).toBe(200);
    expect(GroupsPage.parse(res.body).items.map((g) => g.name)).toEqual(['Listed']);
  });

  it('GET /groups/:id answers one group', async () => {
    const { id } = await newGroup('Read one');
    const res = await manager('get', `/groups/${id}`);
    expect(res.status).toBe(200);
    expect(Group.parse(res.body).name).toBe('Read one');
  });

  it('PATCH /groups/:id renames it', async () => {
    const { id } = await newGroup('Before');
    const res = await admin('patch', `/groups/${id}`, { name: 'After' });
    expect(res.status).toBe(200);
    expect((await groupRow(t, id))?.name).toBe('After');
  });

  it('POST /groups/:id/members/add adds people', async () => {
    const { id } = await newGroup('Add to me');
    const res = await admin('post', `/groups/${id}/members/add`, { personIds: [ada, bob] });
    expect(res.status).toBe(200);
    expect(GroupMembersAdded.parse(res.body).added).toEqual([ada, bob]);
    expect(await membershipsOf(t, id)).toEqual([`${ada} manual`, `${bob} manual`].sort());
  });

  it('GET /groups/:id/members lists them', async () => {
    const { id } = await newGroup('List my members');
    await admin('post', `/groups/${id}/members/add`, { personIds: [ada, bob] });
    const res = await manager('get', `/groups/${id}/members`);
    expect(res.status).toBe(200);
    expect(GroupMembersPage.parse(res.body).items.map((m) => m.displayName)).toEqual([
      'Ada',
      'Bob',
    ]);
  });

  it('POST /groups/:id/members/remove removes people', async () => {
    const { id } = await newGroup('Remove from me');
    await admin('post', `/groups/${id}/members/add`, { personIds: [ada, bob] });
    const res = await admin('post', `/groups/${id}/members/remove`, { personIds: [ada] });
    expect(res.status).toBe(200);
    expect(GroupMembersRemoved.parse(res.body).removed).toEqual([ada]);
    expect(await membershipsOf(t, id)).toEqual([`${bob} manual`]);
  });

  it('GET /people/:id/groups lists the groups of one person', async () => {
    const loner = await seedPerson(t.db, org);
    const { id } = await newGroup('Of the loner');
    await admin('post', `/groups/${id}/members/add`, { personIds: [loner] });
    const res = await manager('get', `/people/${loner}/groups`);
    expect(res.status).toBe(200);
    expect(GroupsOfPersonPage.parse(res.body).items.map((g) => g.name)).toEqual(['Of the loner']);
  });

  it('DELETE /groups/:id removes the group and its memberships', async () => {
    const { id } = await newGroup('Delete me');
    await admin('post', `/groups/${id}/members/add`, { personIds: [ada] });
    const res = await admin('delete', `/groups/${id}`);
    expect(res.status).toBe(204);
    expect(await groupRow(t, id)).toBeUndefined();
    expect(await membershipsOf(t, id)).toEqual([]);
  });

  it('asks to sign in when there is no token', async () => {
    const res = await request(server).get('/groups');
    expect(res.status).toBe(401);
    expect(ErrorBody.parse(res.body).error.code).toBe('unauthenticated');
  });

  it('turns away a signed-in person with no role, and a manager who tries to change', async () => {
    const learner = await as('learner-subject', 'get', '/groups');
    const change = await as('manager-subject', 'post', '/groups', { name: 'Not allowed' });
    expect([learner.status, change.status]).toEqual([403, 403]);
  });

  it('answers 404 to another organisation’s admin, and lists them nothing', async () => {
    const { id } = await newGroup('Ours only');
    const read = await as('other-admin-subject', 'get', `/groups/${id}`);
    const add = await as('other-admin-subject', 'post', `/groups/${id}/members/add`, {
      personIds: [ada],
    });
    const list = await as('other-admin-subject', 'get', '/groups');
    expect([read.status, add.status]).toEqual([404, 404]);
    expect(GroupsPage.parse(list.body).items).toEqual([]);
    expect(await membershipsOf(t, id)).toEqual([]);
  });

  it('adds none of another organisation’s person and says nothing about them', async () => {
    const outsider = await seedPerson(t.db, otherOrg, { email: 'secret@example.test' });
    const { id } = await newGroup('Mixed batch');
    const res = await admin('post', `/groups/${id}/members/add`, { personIds: [outsider, ada] });
    expect(res.body).toEqual({
      added: [ada],
      alreadyMembers: [],
      notAdded: [{ personId: outsider, reason: 'not_found' }],
    });
    expect(await membershipsOf(t, id)).toEqual([`${ada} manual`]);
  });

  it('a group written by a sync is read like any other but not changed by hand', async () => {
    const id = await seedGroup(t, org, { name: 'Synced e2e', source: 'directory', sourceId: 'e1' });
    const read = await manager('get', `/groups/${id}`);
    const rename = await admin('patch', `/groups/${id}`, { name: 'Renamed e2e' });
    expect(Group.parse(read.body).source).toBe('directory');
    expect(rename.status).toBe(409);
  });
});

describe('the app', () => {
  const routes = (server: Express) => server.locals.routes as RouteInfo[];
  const groupRoutes = (server: Express) =>
    routes(server).filter((r) => r.path.startsWith('/groups') || r.path.endsWith('/groups'));

  it('declares the nine group routes whether or not it has a database, none of them public', () => {
    const declared = groupRoutes(createApp());
    expect(declared).toHaveLength(9);
    expect(declared.filter((r) => r.access === 'public')).toEqual([]);
    expect(declared.map((r) => r.access).sort()).toEqual([
      ...Array<string>(5).fill('people.manage'),
      ...Array<string>(4).fill('people.read'),
    ]);
  });
});
