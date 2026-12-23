import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { scimClient } from '../../__tests__/scim.js';

const CORE = 'urn:ietf:params:scim:schemas:core:2.0';
let t: OpenTestDb;
let client: Awaited<ReturnType<typeof scimClient>>;

beforeAll(async () => {
  t = await openTestDb();
  client = await scimClient(t, await seedOrganisation(t.db));
});

afterAll(async () => {
  await t.close();
});

describe.each(['User', 'Group'])('SCIM %s attribute selection', (type) => {
  const collection = `/${type}s`;
  const schemas = [`${CORE}:${type}`];
  const omit = type === 'User' ? 'userName,active,emails' : 'members';
  const input = (displayName: string) =>
    type === 'User' ? { userName: `${displayName}@example.test`, displayName } : { displayName };

  it('projects each list entry and the individual resource without changing the version', async () => {
    const full = await client
      .call('post', collection, { ...input('Support'), externalId: 'dir' })
      .expect(201);
    const { id, meta } = full.body;
    const filter = type === 'User' ? 'externalId eq "dir"' : 'displayName eq "Support"';
    const expected = { id, schemas, meta, displayName: 'Support' };
    for (const query of [
      { attributes: ' DISPLAYname, unknown ' },
      { excludedAttributes: `id,schemas,meta, EXTERNALID, ${omit}` },
    ]) {
      const page = await client
        .call('get', collection)
        .query({ filter, ...query })
        .expect(200);
      expect(page.body).toEqual({
        schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
        startIndex: 1,
        itemsPerPage: 1,
        totalResults: 1,
        Resources: [expected],
      });
      const single = await client.call('get', `${collection}/${id}`).query(query).expect(200);
      expect(single.body).toEqual(expected);
      expect(single.headers.etag).toBe(full.headers.etag);
    }
  });

  it('projects POST, PUT and PATCH responses and accepts their ETags for subsequent writes', async () => {
    const created = await client
      .call('post', collection, { ...input('Sales'), externalId: 'sales' })
      .query({ attributes: 'externalId' })
      .expect(201);
    const { id, meta } = created.body;
    expect(created.body).toEqual({ id, schemas, meta, externalId: 'sales' });
    expect(meta.version).toBe(created.headers.etag);
    const path = `${collection}/${id}`;
    const replaced = await client
      .call('put', path, { ...input('Team'), externalId: 'sales' })
      .set('If-Match', created.headers.etag)
      .query({ excludedAttributes: `displayName,${omit}` })
      .expect(200);
    expect(replaced.body).toEqual({ id, schemas, meta: replaced.body.meta, externalId: 'sales' });
    expect(replaced.body.meta.version).toBe(replaced.headers.etag);
    const patched = await client
      .call('patch', path, {
        Operations: [{ op: 'replace', path: 'externalId', value: 'team' }],
      })
      .set('If-Match', replaced.headers.etag)
      .query({ attributes: 'displayName' })
      .expect(200);
    const full = await client.call('get', path).expect(200);
    expect(full.body.externalId).toBe('team');
    expect(patched.body).toEqual({ id, schemas, meta: full.body.meta, displayName: 'Team' });
    expect(patched.headers.etag).toBe(full.headers.etag);
  });

  it('rejects mutually exclusive parameters before writing', async () => {
    const body = input('Invalid');
    await client
      .call('post', collection, body)
      .query({ attributes: 'displayName', excludedAttributes: 'displayName' })
      .expect(400);
    await client.call('post', collection, body).expect(201);
  });
});

it('selects qualified and unqualified sub-attributes across names, emails and members', async () => {
  const created = await client
    .call('post', '/Users', {
      userName: 'pat@example.test',
      name: { givenName: 'Pat', familyName: 'Lee' },
    })
    .expect(201);
  const { id, schemas, meta } = created.body;
  const user = await client
    .call('get', `/Users/${id}`)
    .query({ attributes: `${CORE}:USER:Name.givenname, Emails.VALUE` })
    .expect(200);
  expect(user.body).toEqual({
    id,
    schemas,
    meta,
    name: { givenName: 'Pat' },
    emails: [{ value: 'pat@example.test' }],
  });
  const group = await client
    .call('post', '/Groups', { displayName: 'Reviewers', members: [{ value: id }] })
    .query({ excludedAttributes: `${CORE}:Group:members.$ref, members.type` })
    .expect(201);
  expect(group.body.members).toEqual([{ value: id }]);
});
