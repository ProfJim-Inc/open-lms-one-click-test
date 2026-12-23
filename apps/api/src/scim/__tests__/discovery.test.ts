import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { scimClient } from '../../__tests__/scim.js';
import { createApp } from '../../app.js';

let t: OpenTestDb;
let client: Awaited<ReturnType<typeof scimClient>>;
const CORE = 'urn:ietf:params:scim:schemas:core:2.0';
const LIST = 'urn:ietf:params:scim:api:messages:2.0:ListResponse';

beforeAll(async () => {
  t = await openTestDb();
  client = await scimClient(t, await seedOrganisation(t.db));
});

afterAll(async () => {
  await t.close();
});

describe('SCIM discovery', () => {
  it.each(['/ServiceProviderConfig', '/ResourceTypes', '/Schemas'])(
    'requires a SCIM token on %s',
    async (path) => {
      await request(createApp({ db: t.db }))
        .get(`/scim/v2${path}`)
        .expect('WWW-Authenticate', /Bearer/)
        .expect(401);
    },
  );

  it('describes the capabilities and bearer credentials a client can use', async () => {
    const res = await client
      .call('get', '/ServiceProviderConfig')
      .expect('Content-Type', /application\/scim\+json/)
      .expect(200);
    expect(res.body).toMatchObject({
      schemas: [`${CORE}:ServiceProviderConfig`],
      authenticationSchemes: [{ type: 'oauthbearertoken', primary: true }],
      patch: { supported: true },
      filter: { supported: true, maxResults: 100 },
      etag: { supported: true },
      changePassword: { supported: false },
      bulk: { supported: false },
      sort: { supported: false },
      meta: {
        resourceType: 'ServiceProviderConfig',
        location: expect.stringMatching(/\/scim\/v2\/ServiceProviderConfig$/),
        version: expect.stringMatching(/^W\/"[^"]+"$/),
      },
    });
    expect(res.headers.etag).toBe(res.body.meta.version);
    expect(res.headers.location).toBe(res.body.meta.location);
  });

  it('lists both types and their schemas even when a client requests a short page', async () => {
    const types = await client.call('get', '/ResourceTypes?count=1').expect(200);
    expect(types.body).toMatchObject({
      schemas: [LIST],
      totalResults: 2,
      itemsPerPage: 2,
      startIndex: 1,
      Resources: [
        { id: 'User', endpoint: '/Users', schema: `${CORE}:User` },
        { id: 'Group', endpoint: '/Groups', schema: `${CORE}:Group` },
      ],
    });
    const schemas = await client.call('get', '/Schemas?startIndex=2').expect(200);
    expect(schemas.body).toMatchObject({
      schemas: [LIST],
      totalResults: 2,
      Resources: [
        { id: `${CORE}:User`, name: 'User' },
        { id: `${CORE}:Group`, name: 'Group' },
      ],
    });
  });

  it.each(['User', 'Group'])('links the %s resource type to a readable schema', async (name) => {
    const type = await client.call('get', `/ResourceTypes/${name}`).expect(200);
    expect(type.body).toMatchObject({
      schemas: [`${CORE}:ResourceType`],
      name,
      schema: `${CORE}:${name}`,
      meta: { resourceType: 'ResourceType' },
    });
    const schema = await client
      .call('get', `/Schemas/${encodeURIComponent(type.body.schema)}`)
      .expect(200);
    expect(schema.body).toMatchObject({
      schemas: [`${CORE}:Schema`],
      id: `${CORE}:${name}`,
      name,
      meta: { resourceType: 'Schema' },
    });
    expect(new URL(schema.body.meta.location).pathname).toBe(`/scim/v2/Schemas/${CORE}:${name}`);
  });

  it('reports the user matching fields and the supported email sub-attributes', async () => {
    const res = await client.call('get', `/Schemas/${CORE}:User`).expect(200);
    expect(res.body.attributes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'userName',
          required: true,
          caseExact: false,
          uniqueness: 'server',
        }),
        expect.objectContaining({ name: 'externalId', caseExact: true }),
        expect.objectContaining({ name: 'active', type: 'boolean' }),
        expect.objectContaining({
          name: 'emails',
          type: 'complex',
          multiValued: true,
          subAttributes: expect.arrayContaining([
            expect.objectContaining({ name: 'value', type: 'string' }),
            expect.objectContaining({ name: 'type', canonicalValues: ['work'] }),
            expect.objectContaining({ name: 'primary', type: 'boolean' }),
          ]),
        }),
      ]),
    );
  });

  it('advertises only users as group members', async () => {
    const res = await client.call('get', `/Schemas/${CORE}:Group`).expect(200);
    expect(res.body.attributes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'displayName', required: true, uniqueness: 'server' }),
        expect.objectContaining({
          name: 'members',
          type: 'complex',
          multiValued: true,
          subAttributes: expect.arrayContaining([
            expect.objectContaining({ name: 'value', mutability: 'immutable' }),
            expect.objectContaining({ name: '$ref', type: 'reference', referenceTypes: ['User'] }),
          ]),
        }),
      ]),
    );
  });

  it.each(['/Schemas', '/ResourceTypes'])('rejects a filter on %s', async (path) => {
    const res = await client.call('get', path).query({ filter: 'name eq "User"' }).expect(403);
    expect(res.body).toMatchObject({ scimType: 'invalidFilter', status: '403' });
  });

  it.each(['/Schemas/unknown', '/ResourceTypes/unknown'])(
    'returns a SCIM error for %s',
    async (path) => {
      const res = await client.call('get', path).expect(404);
      expect(res.body).toMatchObject({
        schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
        status: '404',
        detail: expect.any(String),
      });
    },
  );
});
