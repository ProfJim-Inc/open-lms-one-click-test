import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, seedUnit, type OpenTestDb } from '@open-lms/db/testing';
import { scimClient } from '../../__tests__/scim.js';
import { signedInAs } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';

const SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:User';
const PATCH = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';

let t: OpenTestDb;
let org: string;
let client: Awaited<ReturnType<typeof scimClient>>;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  client = await scimClient(t, org);
});

afterAll(async () => {
  await t.close();
});

const admin = () => request(createApp({ db: t.db, authenticate: signedInAs(client.admin) }));

async function provision(userName: string): Promise<string> {
  const res = await client
    .call('post', '/Users', { schemas: [SCHEMA], userName, externalId: userName })
    .expect(201);
  return (res.body as { id: string }).id;
}

async function placedAndManaging(userName: string) {
  const unit = await seedUnit(t.db, org, { name: userName });
  const id = await provision(userName);
  await admin().put(`/org-units/${unit}/members/${id}`).expect(200);
  await admin().put(`/org-units/${unit}/roles/manager/people/${id}`).expect(200);
  return { unit, id };
}

async function statusIn(unit: string, list: 'members' | 'roles', id: string) {
  const res = await admin().get(`/org-units/${unit}/${list}`).expect(200);
  const { items } = res.body as { items: { id: string; status: string }[] };
  return items.find((item) => item.id === id)?.status;
}

// SCIM never deletes a person: it deactivates and withdraws them, so nothing cascades into units.
describe('a person SCIM removes', () => {
  it('keeps their place in a unit and their role over it, both listed as deactivated', async () => {
    const { unit, id } = await placedAndManaging('removed@example.test');

    await client.call('delete', `/Users/${id}`).expect(204);

    expect(await statusIn(unit, 'members', id)).toBe('deactivated');
    expect(await statusIn(unit, 'roles', id)).toBe('deactivated');
    const res = await admin().delete(`/org-units/${unit}`);
    expect(res.status).toBe(409);
  });

  it('cannot be placed in another unit or given a role over it', async () => {
    const { id } = await placedAndManaging('refused@example.test');
    const other = await seedUnit(t.db, org, { name: 'Other' });
    await client.call('delete', `/Users/${id}`).expect(204);

    const placed = await admin().put(`/org-units/${other}/members/${id}`);
    const given = await admin().put(`/org-units/${other}/roles/manager/people/${id}`);

    expect([placed.status, given.status]).toEqual([409, 409]);
    expect(await statusIn(other, 'members', id)).toBeUndefined();
    expect(await statusIn(other, 'roles', id)).toBeUndefined();
  });

  it('can still be taken out of the unit and stripped of the role by hand', async () => {
    const { unit, id } = await placedAndManaging('cleared@example.test');
    await client.call('delete', `/Users/${id}`).expect(204);

    await admin().delete(`/org-units/${unit}/members/${id}`).expect(200);
    await admin().delete(`/org-units/${unit}/roles/manager/people/${id}`).expect(200);

    expect(await statusIn(unit, 'members', id)).toBeUndefined();
    expect(await statusIn(unit, 'roles', id)).toBeUndefined();
  });

  // As with roles across the organisation and groups joined by hand, what was given by hand stays.
  it('gets the same place and role back when the directory provisions them again', async () => {
    const { unit, id } = await placedAndManaging('returning@example.test');
    await client.call('delete', `/Users/${id}`).expect(204);

    const again = await provision('returning@example.test');

    expect(again).toBe(id);
    expect(await statusIn(unit, 'members', id)).toBe('invited');
    expect(await statusIn(unit, 'roles', id)).toBe('invited');
  });
});

describe('a person SCIM deactivates', () => {
  it('keeps their place and role, listed as deactivated, until the directory turns them on again', async () => {
    const { unit, id } = await placedAndManaging('paused@example.test');
    const active = (value: boolean) =>
      client
        .call('patch', `/Users/${id}`, {
          schemas: [PATCH],
          Operations: [{ op: 'replace', path: 'active', value }],
        })
        .expect(200);

    await active(false);
    expect(await statusIn(unit, 'members', id)).toBe('deactivated');
    expect(await statusIn(unit, 'roles', id)).toBe('deactivated');

    await active(true);
    expect(await statusIn(unit, 'members', id)).toBe('invited');
    expect(await statusIn(unit, 'roles', id)).toBe('invited');
  });
});
