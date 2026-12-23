import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { groupRow, hold, membershipsOf, seedGroup } from '../../__tests__/groups.js';
import { scimClient } from '../../__tests__/scim.js';

const GROUP = 'urn:ietf:params:scim:schemas:core:2.0:Group';
const PATCH = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';
const LIST = 'urn:ietf:params:scim:api:messages:2.0:ListResponse';
let t: OpenTestDb;
let org: string;
let otherOrg: string;
let ada: string;
let bob: string;
let client: Awaited<ReturnType<typeof scimClient>>;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  otherOrg = await seedOrganisation(t.db);
  ada = await seedPerson(t.db, org);
  bob = await seedPerson(t.db, org);
  client = await scimClient(t, org);
});

afterAll(async () => {
  await t.close();
});

const patch = (id: string, ...Operations: object[]) =>
  client.call('patch', `/Groups/${id}`, { schemas: [PATCH], Operations });

describe('SCIM Groups', () => {
  it('creates a group with a stable external id and unique user references', async () => {
    const created = await client
      .call('post', '/Groups', {
        schemas: [GROUP],
        displayName: ' First   aiders ',
        externalId: 'hr-1',
        organisationId: otherOrg,
        members: [{ value: ada }, { value: ada.toUpperCase() }],
      })
      .set('x-request-id', 'group-create')
      .expect(201);
    const id = created.body.id as string;
    const baseUrl = 'http://lms.example.test/scim/v2';
    expect(created.body).toMatchObject({
      schemas: [GROUP],
      displayName: 'First aiders',
      externalId: 'hr-1',
      members: [{ value: ada, type: 'User', $ref: `${baseUrl}/Users/${ada}` }],
      meta: {
        resourceType: 'Group',
        location: `${baseUrl}/Groups/${id}`,
        created: expect.any(String),
        lastModified: expect.any(String),
      },
    });
    expect(created.headers.location).toBe(created.body.meta.location);
    expect(created.headers.etag).toBe(created.body.meta.version);
    expect(await groupRow(t, id)).toMatchObject({
      organisationId: org,
      name: 'First aiders',
      source: 'scim',
      sourceId: 'hr-1',
    });
    const read = await client.call('get', `/Groups/${id}`).expect(200);
    expect(read.body).toEqual(created.body);
    const events = (await t.db.select().from(schema.auditEvents)).filter(
      (event) => event.targetId === id,
    );
    expect(events.map((event) => event.action).sort()).toEqual([
      'group.created',
      'group.members_added',
    ]);
    for (const event of events) {
      expect(event).toMatchObject({
        actorType: 'scim_token',
        actorId: client.tokenId,
        requestId: 'group-create',
      });
    }
  });

  it('paginates all local groups by name and applies case-insensitive equality before paging', async () => {
    const local = await seedOrganisation(t.db);
    const { call } = await scimClient(t, local);
    await seedGroup(t, local, { name: 'Platform 2' });
    const id = await seedGroup(t, local, {
      name: 'Platform',
      source: 'directory',
      sourceId: 'hidden',
    });
    await seedGroup(t, otherOrg, { name: 'Platform' });
    const page = await call('get', '/Groups?startIndex=2&count=1').expect(200);
    expect(page.body).toMatchObject({
      schemas: [LIST],
      totalResults: 2,
      startIndex: 2,
      itemsPerPage: 1,
      Resources: [{ displayName: 'Platform 2' }],
    });
    const empty = await call('get', '/Groups?count=0').expect(200);
    expect(empty.body).toMatchObject({ totalResults: 2, itemsPerPage: 0, Resources: [] });
    const result = await call('get', '/Groups')
      .query({ filter: 'DISPLAYNAME eq "platform"', excludedAttributes: 'members' })
      .expect(200);
    expect(result.body).toMatchObject({
      totalResults: 1,
      Resources: [{ id, displayName: 'Platform' }],
    });
    expect(result.body.Resources[0]).not.toHaveProperty('members');
    expect(result.body.Resources[0]).not.toHaveProperty('externalId');
    const read = await call('get', `/Groups/${id}?excludedAttributes=members`).expect(200);
    expect(read.body).not.toHaveProperty('members');
    const bad = await call('get', '/Groups').query({ filter: 'userName eq "X"' }).expect(400);
    expect(bad.body.scimType).toBe('invalidFilter');
  });

  it('matches the same name even when the directory sends the original spacing and Unicode', async () => {
    const displayName = '  Cafe\u0301   club ';
    const created = await client.call('post', '/Groups', { displayName }).expect(201);
    const list = await client
      .call('get', '/Groups')
      .query({ filter: `displayName eq "${displayName}"` })
      .expect(200);
    expect(list.body.Resources).toMatchObject([{ id: created.body.id, displayName: 'Café club' }]);
  });

  it('checks If-Match for group edits and deletion against the complete effective membership', async () => {
    const id = await seedGroup(t, org, { name: 'Guarded', source: 'scim' });
    const path = `/Groups/${id}`;
    const before = await client.call('get', path).expect(200);
    await hold(t, { organisationId: org, groupId: id, userId: ada });
    const current = await client.call('get', path).expect(200);
    const omitted = await client.call('get', path + '?excludedAttributes=members').expect(200);
    const list = await client
      .call('get', '/Groups')
      .query({ filter: 'displayName eq "Guarded"', excludedAttributes: 'members' })
      .expect(200);
    expect(omitted.headers.etag).toBe(current.headers.etag);
    expect(list.body.Resources[0].meta.version).toBe(current.headers.etag);

    const put = () => client.call('put', path, { displayName: 'Conditional update' });
    const add = () => patch(id, { op: 'add', path: 'members', value: [{ value: bob }] });
    const remove = () => client.call('delete', path);
    for (const request of [put, add, remove]) {
      const stale = await request().set('If-Match', before.headers.etag).expect(412);
      expect(stale.body.status).toBe('412');
    }
    expect((await client.call('get', path)).body).toEqual(current.body);
    expect(await membershipsOf(t, id)).toEqual([`${ada} manual`]);
    const renamed = await put().set('If-Match', omitted.headers.etag).expect(200);
    const added = await add().set('If-Match', renamed.headers.etag).expect(200);
    expect(added.body.members).toHaveLength(2);
    await remove().set('If-Match', renamed.headers.etag).expect(412);
    await remove().set('If-Match', added.headers.etag).expect(204);
  });

  it('applies Okta and Entra member changes in order and does not duplicate a replay', async () => {
    const id = await seedGroup(t, org, { source: 'scim' });
    const run = () =>
      patch(
        id,
        { op: 'Add', path: 'members', value: [{ value: ada, $ref: null }, { value: bob }] },
        { op: 'remove', path: `members[value eq "${ada}"]` },
        { op: 'replace', value: { id, displayName: 'On call' } },
      ).expect(200);
    const first = await run();
    expect(first.body).toMatchObject({ displayName: 'On call', members: [{ value: bob }] });
    expect((await run()).body).toEqual(first.body);
    const removed = await patch(id, {
      op: 'Remove',
      path: 'members',
      value: [{ $ref: null, value: bob }],
    }).expect(200);
    expect(removed.body.members).toEqual([]);
    expect(await membershipsOf(t, id)).toEqual([]);
  });

  it('replaces only SCIM memberships and retains independent local holds', async () => {
    const id = await seedGroup(t, org, { source: 'scim', sourceId: 'replace-before' });
    await hold(t, { organisationId: org, groupId: id, userId: ada });
    await patch(id, { op: 'add', value: { members: [{ value: ada }] } }).expect(200);
    const put = () =>
      client
        .call('put', `/Groups/${id}`, {
          displayName: 'Renamed',
          externalId: 'replace-after',
          members: [{ value: bob }],
        })
        .expect(200);
    const replaced = await put();
    expect(replaced.body).toMatchObject({ displayName: 'Renamed', externalId: 'replace-after' });
    expect(replaced.body.members.map((m: { value: string }) => m.value)).toEqual([ada, bob].sort());
    expect(await membershipsOf(t, id)).toEqual([`${ada} manual`, `${bob} scim`].sort());
    expect((await put()).body).toEqual(replaced.body);
    const cleared = await client
      .call('put', `/Groups/${id}`, { displayName: 'Renamed' })
      .expect(200);
    expect(cleared.body).not.toHaveProperty('externalId');
    expect(cleared.body.members).toMatchObject([{ value: ada }]);
    expect(await membershipsOf(t, id)).toEqual([`${ada} manual`]);
  });

  it('changes the version for a manual membership even when the group row is untouched', async () => {
    const id = await seedGroup(t, org, { source: 'scim' });
    const get = () => client.call('get', `/Groups/${id}`).expect(200);
    const before = await get();
    await hold(t, { organisationId: org, groupId: id, userId: ada });
    const after = await get();
    expect(after.body.meta.version).not.toBe(before.body.meta.version);
    expect(after.headers.etag).toBe(after.body.meta.version);
    expect((await get()).body.meta.version).toBe(after.body.meta.version);
  });

  it('preserves a connector’s private id when replacing its membership list', async () => {
    const id = await seedGroup(t, org, {
      source: 'directory',
      sourceId: 'private',
      name: 'Contractors',
    });
    const updated = await client
      .call('put', `/Groups/${id}`, {
        displayName: 'Contractors',
        members: [{ value: ada }],
      })
      .expect(200);
    expect(updated.body).not.toHaveProperty('externalId');
    expect(updated.body.members).toMatchObject([{ value: ada }]);
    await patch(id, { op: 'replace', path: 'externalId', value: 'private' }).expect(403);
    expect(await groupRow(t, id)).toMatchObject({ source: 'directory', sourceId: 'private' });
  });

  it('can maintain a membership in a local group but cannot rename it or delete it', async () => {
    const id = await seedGroup(t, org, { name: 'Manual' });
    await patch(id, { op: 'add', path: 'members', value: [{ value: ada }] }).expect(200);
    await patch(id, { op: 'replace', path: 'displayName', value: 'SCIM takeover' }).expect(403);
    await client.call('delete', `/Groups/${id}`).expect(403);
    expect(await groupRow(t, id)).toMatchObject({ name: 'Manual', source: 'manual' });
    expect(await membershipsOf(t, id)).toEqual([`${ada} scim`]);
  });

  it('gives the same missing-group answer across organisations and refuses foreign members atomically', async () => {
    const other = await seedGroup(t, otherOrg, { source: 'scim' });
    const foreign = await seedPerson(t.db, otherOrg);
    const id = await seedGroup(t, org, { source: 'scim', name: 'Unchanged' });
    for (const missing of [other, crypto.randomUUID(), 'not-an-id']) {
      await client.call('get', `/Groups/${missing}`).expect(404);
      await client.call('put', `/Groups/${missing}`, { displayName: 'Another' }).expect(404);
      await patch(missing, { op: 'add', path: 'members', value: [{ value: ada }] }).expect(404);
      await client.call('delete', `/Groups/${missing}`).expect(404);
    }
    const response = await patch(
      id,
      { op: 'replace', path: 'displayName', value: 'Must roll back' },
      { op: 'add', path: 'members', value: [{ value: ada }, { value: foreign }] },
    ).expect(400);
    expect(response.body).toMatchObject({ scimType: 'invalidValue', status: '400' });
    expect(response.text).not.toContain(foreign);
    expect(await groupRow(t, id)).toMatchObject({ name: 'Unchanged' });
    expect(await membershipsOf(t, id)).toEqual([]);
  });

  it('maps duplicate names and external ids to uniqueness errors without partial updates', async () => {
    const id = await seedGroup(t, org, { source: 'scim', name: 'Reserved', sourceId: 'reserved' });
    for (const input of [
      { displayName: 'RESERVED' },
      { displayName: 'New', externalId: 'reserved' },
    ]) {
      const response = await client.call('post', '/Groups', input).expect(409);
      expect(response.body.scimType).toBe('uniqueness');
    }
    const second = await seedGroup(t, org, { source: 'scim' });
    await client
      .call('put', `/Groups/${second}`, { displayName: 'Reserved', members: [{ value: bob }] })
      .expect(409);
    expect(await membershipsOf(t, second)).toEqual([]);
    await patch(second, { op: 'replace', path: 'externalId', value: 'reserved' }).expect(409);
    expect(await groupRow(t, id)).toMatchObject({ sourceId: 'reserved' });
  });

  it('withdraws a deleted user from SCIM groups while keeping their manual membership', async () => {
    const provision = () =>
      client
        .call('post', '/Users', {
          userName: 'former-member@example.test',
          externalId: 'former-member',
        })
        .expect(201);
    const userId = (await provision()).body.id as string;
    const created = await client
      .call('post', '/Groups', {
        displayName: 'Shared membership',
        members: [{ value: userId }],
      })
      .expect(201);
    const groupId = created.body.id as string;
    await hold(t, { organisationId: org, groupId, userId });
    expect(await membershipsOf(t, groupId)).toEqual([`${userId} manual`, `${userId} scim`]);
    await client
      .call('delete', `/Users/${userId}`)
      .set('x-request-id', 'withdraw-member')
      .expect(204);

    const read = () => client.call('get', `/Groups/${groupId}`).expect(200);
    const hidden = await read();
    expect(hidden.body.members).toEqual([]);
    expect(hidden.headers.etag).not.toBe(created.headers.etag);
    expect(await membershipsOf(t, groupId)).toEqual([`${userId} manual`]);
    const events = await t.db.select().from(schema.auditEvents);
    expect(
      events.filter((event) => event.targetId === groupId && event.requestId === 'withdraw-member'),
    ).toMatchObject([
      { action: 'group.members_removed', actorType: 'scim_token', actorId: client.tokenId },
    ]);

    expect((await provision()).body.id).toBe(userId);
    const restored = await read();
    expect(restored.body.members).toMatchObject([{ value: userId }]);
    expect(restored.headers.etag).not.toBe(hidden.headers.etag);
    expect(await membershipsOf(t, groupId)).toEqual([`${userId} manual`]);
  });

  it('deletes a SCIM group and its memberships while keeping users', async () => {
    const id = await seedGroup(t, org, { source: 'scim' });
    await patch(id, { op: 'add', path: 'members', value: [{ value: ada }] }).expect(200);
    await client.call('delete', `/Groups/${id}`).expect(204);
    await client.call('get', `/Groups/${id}`).expect(404);
    expect(await membershipsOf(t, id)).toEqual([]);
    expect((await t.db.select().from(schema.users)).some((user) => user.id === ada)).toBe(true);
  });
});
