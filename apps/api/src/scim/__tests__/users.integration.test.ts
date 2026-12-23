import request from 'supertest';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { as, auditAbout, personRow, seedPrincipal, seedSignedIn } from '../../__tests__/people.js';
import { scimClient } from '../../__tests__/scim.js';
import { createApp } from '../../app.js';

const USERS = '/Users';
const SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:User';
const PATCH = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';
const ERROR = 'urn:ietf:params:scim:api:messages:2.0:Error';
let t: OpenTestDb;
let org: string;
let client: Awaited<ReturnType<typeof scimClient>>;
let other: typeof client;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  client = await scimClient(t, org);
  other = await scimClient(t, await seedOrganisation(t.db));
});

afterAll(async () => {
  await t.close();
});

const create = (userName: string, fields = {}) =>
  client.call('post', USERS, { schemas: [SCHEMA], userName, ...fields });
const user = (id: string) => `${USERS}/${id}`;
const patch = (id: string, ...Operations: object[]) =>
  client.call('patch', user(id), { schemas: [PATCH], Operations });
const search = (filter: string) => client.call('get', USERS).query({ filter });

describe('a write Postgres stopped to let another change through', () => {
  it.each(['55P03', '40P01', '40001'])(
    'is answered as busy, to be sent again, and never as a duplicate (%s)',
    async (code) => {
      const own = await openTestDb();
      try {
        const busy = await scimClient(own, await seedOrganisation(own.db));
        await own.db.execute(
          sql.raw(`create function give_way() returns trigger language plpgsql as
            $$ begin raise exception 'stopped' using errcode = '${code}'; end $$`),
        );
        await own.db.execute(
          sql`create trigger give_way before insert on users
              for each statement execute function give_way()`,
        );

        const res = await busy.call('post', USERS, {
          schemas: [SCHEMA],
          userName: 'Ada',
          emails: [{ type: 'work', value: 'ada@example.test' }],
        });

        expect(res.status).toBe(503);
        expect(res.headers['retry-after']).toBe('5');
        expect(res.body).toEqual({
          schemas: [ERROR],
          status: '503',
          detail: 'Another change is being made right now. Try again.',
        });
      } finally {
        await own.close();
      }
    },
  );
});

describe('SCIM people', () => {
  it('creates an invited learner, maps names, work address and externalId, and audits only the token id', async () => {
    const res = await create('Ada', {
      name: { givenName: 'Ada', familyName: 'Lovelace' },
      emails: [
        { value: 'home@example.test', type: 'home' },
        { type: 'work', value: 'ADA@example.test' },
      ],
      active: true,
      externalId: 'hr-001',
      password: 'never-echo',
      organisationId: other.admin.organisationId,
    })
      .set('x-request-id', 'create-ada')
      .expect(201)
      .expect('Content-Type', /application\/scim\+json/);
    const { id, meta } = res.body;
    expect(res.body).toMatchObject({
      schemas: [SCHEMA],
      userName: 'Ada',
      active: true,
      externalId: 'hr-001',
      displayName: 'Ada Lovelace',
      name: { givenName: 'Ada', familyName: 'Lovelace' },
      emails: [{ type: 'work', value: 'ada@example.test', primary: true }],
      meta: {
        resourceType: 'User',
        location: `http://lms.example.test/scim/v2/Users/${id}`,
        created: expect.any(String),
        lastModified: expect.any(String),
      },
    });
    expect(res.text).not.toContain('never-echo');
    expect(res.headers.location).toBe(meta.location);
    expect(res.headers.etag).toBe(meta.version);
    expect((await client.call('get', user(id)).expect(200)).body).toEqual(res.body);
    expect(await personRow(t, id)).toMatchObject({
      organisationId: org,
      status: 'invited',
      source: 'scim',
      sourceId: 'hr-001',
      externalId: null,
      email: 'ada@example.test',
    });
    expect(await auditAbout(t, id)).toEqual([
      {
        action: 'person.created',
        actorType: 'scim_token',
        actorId: client.tokenId,
        requestId: 'create-ada',
        details: {},
      },
    ]);
  });

  it('matches exact usernames, case-sensitive directory ids and only the work address', async () => {
    const {
      body: { id },
    } = await create('Grace', {
      externalId: 'Dir-B',
      emails: [{ value: 'grace@example.test' }],
    }).expect(201);
    for (const filter of [
      'userName eq "grace"',
      'externalId eq "Dir-B"',
      'emails[type eq "work"].value eq "GRACE@example.test"',
    ]) {
      const res = await search(filter).expect(200);
      expect(res.body).toMatchObject({
        schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
        totalResults: 1,
        startIndex: 1,
        itemsPerPage: 1,
        Resources: [{ id }],
      });
    }
    for (const filter of [
      'externalId eq "dir-b"',
      'userName eq "grace@example.test"',
      'userName eq "gr%"',
    ]) {
      expect((await search(filter).expect(200)).body.Resources).toEqual([]);
    }
    for (const filter of [
      'userName sw "Gr"',
      'emails[type eq "home"].value eq "grace@example.test"',
      'bad eq "value"',
    ]) {
      expect((await search(filter).expect(400)).body.scimType).toBe('invalidFilter');
    }
  });

  it('returns 409 uniqueness for case variants, conflicting changes and repeated directory ids', async () => {
    await create('duplicate@example.test', { externalId: 'Dir-dup' }).expect(201);
    const otherPerson = (await create('new@example.test').expect(201)).body;
    for (const call of [
      create('DUPLICATE@example.test', { emails: [{ value: 'different@example.test' }] }),
      create('any@example.test', { externalId: 'Dir-dup' }),
      patch(otherPerson.id, { op: 'replace', path: 'userName', value: 'duplicate@example.test' }),
    ]) {
      const res = await call.expect(409);
      expect(res.body).toMatchObject({
        schemas: [ERROR],
        status: '409',
        scimType: 'uniqueness',
        detail: expect.any(String),
      });
    }
    expect((await client.call('get', user(otherPerson.id))).body).toEqual(otherPerson);
  });

  it('scopes reads, writes, uniqueness and filter totals to the bearer organisation', async () => {
    const userName = 'tenant@example.test';
    const {
      body: { id },
    } = await create(userName, { externalId: 'tenant' }).expect(201);
    expect(
      (await other.call('get', USERS).query({ filter: 'externalId eq "tenant"' })).body
        .totalResults,
    ).toBe(0);
    for (const method of ['get', 'put', 'patch', 'delete'] as const) {
      const res = await other
        .call(method, user(id), {
          userName,
          Operations: [{ op: 'replace', path: 'active', value: false }],
        })
        .expect(404);
      expect(res.body.status).toBe('404');
    }
    await other.call('post', USERS, { userName, externalId: 'tenant' }).expect(201);
    expect((await personRow(t, id))?.status).toBe('invited');
  });

  it('pages in a stable order, including totals on count zero and past the end', async () => {
    const scoped = await scimClient(t, await seedOrganisation(t.db));
    for (const name of ['z', 'a', 'b']) {
      await scoped.call('post', USERS, { userName: `${name}@example.test` }).expect(201);
    }
    const page = async (startIndex: number, count: number) =>
      (await scoped.call('get', USERS).query({ startIndex, count }).expect(200)).body;
    const all = await page(1, 10);
    expect(all.totalResults).toBe(4); // includes the IT admin
    expect(await page(2, 2)).toMatchObject({
      startIndex: 2,
      totalResults: 4,
      itemsPerPage: 2,
      Resources: all.Resources.slice(1, 3),
    });
    expect(await page(1, 0)).toMatchObject({ totalResults: 4, itemsPerPage: 0, Resources: [] });
    expect(await page(10, 2)).toMatchObject({ totalResults: 4, startIndex: 10, Resources: [] });
  });

  it('handles Okta replacement and Entra add, remove, pathless and string booleans without duplicate changes', async () => {
    const {
      body: { id },
    } = await create('patch@example.test', { active: false }).expect(201);
    expect((await personRow(t, id))?.status).toBe('deactivated');
    const first = await patch(
      id,
      { op: 'Replace', value: { active: true, name: { givenName: 'Mae' } } },
      { op: 'Add', path: 'name.familyName', value: 'Jemison' },
      { op: 'add', path: 'externalId', value: 'new-id' },
    ).expect(200);
    expect(first.body).toMatchObject({
      active: true,
      externalId: 'new-id',
      name: { givenName: 'Mae', familyName: 'Jemison' },
    });
    expect(first.body).not.toHaveProperty('displayName');
    const disabled = await patch(id, { op: 'Replace', value: { active: false } }).expect(200);
    expect(disabled.headers.etag).not.toBe(first.headers.etag);
    const repeated = await patch(id, { op: 'Replace', path: 'active', value: 'False' }).expect(200);
    expect(repeated.body).toEqual(disabled.body);
    const changed = await patch(
      id,
      { op: 'Remove', path: 'externalId' },
      { op: 'remove', path: 'name.givenName' },
      { op: 'replace', path: 'emails[type eq "work"].value', value: 'new-work@example.test' },
    ).expect(200);
    expect(changed.body).not.toHaveProperty('externalId');
    expect(changed.body.name).toEqual({ familyName: 'Jemison' });
    expect(changed.body.emails[0].value).toBe('new-work@example.test');
    const replaced = await client
      .call('put', user(id), {
        userName: 'replacement@example.test',
        active: true,
        displayName: 'New Name',
      })
      .expect(200);
    expect(replaced.body).toMatchObject({
      id,
      displayName: 'New Name',
      active: true,
      emails: [{ value: 'replacement@example.test' }],
    });
    expect(replaced.body.name?.familyName).toBeUndefined();
    expect(
      (
        await client.call('put', user(id), {
          userName: 'replacement@example.test',
          active: true,
          displayName: 'New Name',
        })
      ).body,
    ).toEqual(replaced.body);
    const changes = await auditAbout(t, id);
    expect(changes.filter((e) => e.action === 'person.deactivated')).toHaveLength(2);
    for (const change of changes) {
      expect(change).toMatchObject({ actorType: 'scim_token', actorId: client.tokenId });
    }
    expect(JSON.stringify(changes)).not.toContain('@');
  });

  it('keeps a removed displayName unassigned while the structured name remains', async () => {
    const name = { formatted: 'Marie Curie' };
    const { body } = await create('marie@example.test', { name, displayName: 'Dr Curie' }).expect(
      201,
    );
    const removed = await patch(body.id, { op: 'remove', path: 'displayName' }).expect(200);
    expect(removed.body).not.toHaveProperty('displayName');
    expect(removed.body.name).toEqual(name);
    expect((await client.call('get', user(body.id)).expect(200)).body).toEqual(removed.body);
    const changed = await patch(body.id, { op: 'replace', path: 'active', value: false }).expect(
      200,
    );
    expect(changed.body).not.toHaveProperty('displayName');
  });

  it('keeps the stored sign-in email when adding a primary home address', async () => {
    const { body } = await create('work-login', {
      emails: [{ type: 'work', value: 'office@example.test' }],
    }).expect(201);
    const response = await patch(body.id, {
      op: 'add',
      path: 'emails',
      value: [{ type: 'home', primary: true, value: 'home@example.test' }],
    }).expect(200);
    expect((await personRow(t, body.id))?.email).toBe('office@example.test');
    expect(response.body).toEqual(body);
  });

  it('rejects clearing the required work email even when userName is an email', async () => {
    const { body } = await create('login@example.test', {
      emails: [{ type: 'work', value: 'work@example.test' }],
    }).expect(201);
    for (const operation of [
      { op: 'remove', path: 'emails' },
      { op: 'remove', path: 'emails[type eq "work"].value' },
      { op: 'replace', path: 'emails', value: [] },
    ]) {
      const response = await patch(
        body.id,
        { op: 'replace', path: 'displayName', value: 'No change' },
        operation,
      ).expect(400);
      expect(response.body).toMatchObject({ schemas: [ERROR], scimType: 'mutability' });
    }
    expect((await client.call('get', user(body.id)).expect(200)).body).toEqual(body);
    expect(await auditAbout(t, body.id)).toHaveLength(1);
  });

  it('can deactivate a person whose UUID also identifies the calling token', async () => {
    const id = await seedSignedIn(t, org, { id: client.tokenId });
    await patch(id, { op: 'replace', path: 'active', value: false }).expect(200);
    expect((await personRow(t, id))?.status).toBe('deactivated');
  });

  it('preserves the sign-in subject, refuses signed-in email changes and keeps a last IT admin', async () => {
    const id = await seedSignedIn(t, org, { externalId: 'oidc-private', displayName: 'Before' });
    const get = await client.call('get', user(id)).expect(200);
    expect(get.text).not.toContain('oidc-private');
    expect((await search('externalId eq "oidc-private"')).body.totalResults).toBe(0);
    await patch(id, {
      op: 'replace',
      value: { active: false, displayName: 'After', emails: [{ value: 'x@example.test' }] },
    }).expect(409);
    expect(await personRow(t, id)).toMatchObject({
      status: 'active',
      displayName: 'Before',
      externalId: 'oidc-private',
    });
    await patch(client.admin.id, {
      op: 'replace',
      value: { active: false, displayName: 'After' },
    }).expect(409);
    await client.call('delete', user(client.admin.id)).expect(409);
    expect(await auditAbout(t, client.admin.id)).toEqual([]);
    expect((await personRow(t, client.admin.id))?.displayName).toBe(client.admin.displayName);
  });

  it('rejects invalid operations atomically and never silently coerces invalid active values', async () => {
    const {
      body: { id },
    } = await create('invalid@example.test').expect(201);
    for (const op of [
      { op: 'replace', path: 'active', value: 'no' },
      { op: 'remove', path: 'userName' },
      { op: 'add', path: 'roles', value: ['admin'] },
      { op: 'replace', path: 'unknown', value: 42 },
    ]) {
      await patch(id, { op: 'replace', path: 'displayName', value: 'No change' }, op).expect(400);
    }
    expect(await auditAbout(t, id)).toHaveLength(1);
    await create('no-email').expect(400);
    await client.call('post', USERS, {}).expect(400);
    await client.call('get', user('no-such-id')).expect(404);
  });

  it('checks conditional writes against the locked version and rolls stale requests back', async () => {
    const initial = await create('versioned@example.test').expect(201);
    const path = user(initial.body.id);
    const changed = await client
      .call('put', path, { userName: initial.body.userName, displayName: 'Changed' })
      .set('If-Match', initial.headers.etag)
      .expect(200);
    expect(changed.headers.etag).not.toBe(initial.headers.etag);
    for (const method of ['put', 'patch', 'delete'] as const) {
      const res = await client
        .call(method, path, {
          userName: 'stale@example.test',
          Operations: [{ op: 'replace', value: { active: false } }],
        })
        .set('If-Match', initial.headers.etag)
        .expect(412);
      expect(res.body).toMatchObject({ schemas: [ERROR], status: '412' });
    }
    expect((await client.call('get', path)).body).toEqual(changed.body);
    await client.call('delete', path).set('If-Match', changed.headers.etag).expect(204);
  });

  it('makes an admin-reactivated account visible again and keeps the last IT admin protected', async () => {
    const here = await seedOrganisation(t.db);
    const directory = await scimClient(t, here);
    const second = await seedPrincipal(t, here, 'it_admin');
    await directory.call('delete', user(second.id)).expect(204);
    await as(t, directory.admin).post(`/people/${second.id}/reactivate`).expect(200);
    expect((await directory.call('get', user(second.id)).expect(200)).body.active).toBe(true);
    await directory
      .call('patch', user(directory.admin.id), {
        Operations: [{ op: 'replace', value: { active: false } }],
      })
      .expect(200);
    await directory.call('post', USERS, { userName: second.email, active: false }).expect(409);
    await directory.call('delete', user(second.id)).expect(409);
    expect((await personRow(t, second.id))?.status).toBe('active');
  });

  it('withdraws a resource on DELETE, retains the learner and restores the same identity on re-provisioning', async () => {
    const add = () => create('returning@example.test', { externalId: 'returning' });
    const {
      body: { id },
    } = await add().expect(201);
    await client.call('delete', user(id)).expect(204);
    await client.call('get', user(id)).expect(404);
    await client.call('delete', user(id)).expect(404);
    expect((await search('userName eq "returning@example.test"')).body.totalResults).toBe(0);
    expect(await personRow(t, id)).toMatchObject({ status: 'deactivated', sourceId: 'returning' });
    await create('returning@example.test', { externalId: 'different' }).expect(409);
    expect((await add().expect(201)).body).toMatchObject({ id, active: true });
    await add().expect(409);
    expect((await search('externalId eq "returning"')).body.totalResults).toBe(1);
    expect((await auditAbout(t, id)).map((e) => e.action)).toEqual([
      'person.created',
      'person.deactivated',
      'person.removed',
      'person.restored',
      'person.reactivated',
    ]);
  });
});

describe('SCIM HTTP boundary', () => {
  it('uses the configured public address for links behind a TLS proxy', async () => {
    const scimBaseUrl = 'https://public.example.test/lms/scim/v2';
    const api = createApp({ db: t.db, scimBaseUrl });
    const response = await request(api)
      .get('/scim/v2/ServiceProviderConfig')
      .auth(client.token, { type: 'bearer' })
      .expect(200);
    expect(response.headers.location).toBe(`${scimBaseUrl}/ServiceProviderConfig`);
    expect(response.body.meta.location).toBe(response.headers.location);
  });

  it('authenticates before parsing, limits both JSON media types and returns only safe errors', async () => {
    const app = createApp({ db: t.db });
    const post = () => request(app).post('/scim/v2/Users');
    const anonymous = await post().type('json').send('{bad').expect(401);
    expect(anonymous.body).toMatchObject({ schemas: [ERROR], status: '401' });
    for (const type of ['application/json', 'application/scim+json']) {
      const send = (body: string) =>
        post().auth(client.token, { type: 'bearer' }).set('Content-Type', type).send(body);
      const bad = await send('{"secret-value"').expect(400);
      expect(bad.body.scimType).toBe('invalidSyntax');
      expect(bad.text).not.toContain('secret-value');
      const large = await send(JSON.stringify({ x: 'a'.repeat(1024 * 1024) })).expect(413);
      expect(large.body).toMatchObject({ schemas: [ERROR], status: '413' });
    }
    await post().auth(client.token, { type: 'bearer' }).type('text').send('{}').expect(400);
    await client
      .call('get', '/Missing')
      .expect(404)
      .expect('Content-Type', /application\/scim\+json/);
  });
});
