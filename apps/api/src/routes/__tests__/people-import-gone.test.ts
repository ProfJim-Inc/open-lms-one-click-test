import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import * as openLmsDb from '@open-lms/db';
import { openTestDb, seedOrganisation, seedUnit, type OpenTestDb } from '@open-lms/db/testing';
import { as, seedPrincipal } from '../../__tests__/people.js';

vi.mock('@open-lms/db', async (load) => {
  const real = await load<typeof openLmsDb>();
  return { ...real, listUnitNames: vi.fn(real.listUnitNames) };
});

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

// The team is found at the first look, and is gone by the time its people are placed in it.
it.each([
  ['leaves its people out when asked to', '?skipRefused=true', 200, ['a@example.test']],
  ['imports nobody otherwise', '', 409, []],
])('when a team is deleted during an import, %s', async (_what, query, status, added) => {
  const org = await seedOrganisation(t.db);
  const admin = await seedPrincipal(t, org, 'admin');
  const open = { id: await seedUnit(t.db, org, { name: 'Open' }), name: 'Open', parentId: null };
  const gone = { id: crypto.randomUUID(), name: 'Gone', parentId: null };
  vi.mocked(openLmsDb.listUnitNames).mockResolvedValueOnce([open, gone]);

  const res = await as(t, admin)
    .post(`/people/import${query}`)
    .set('content-type', 'text/csv')
    .send('email,team\na@example.test,Open\nb@example.test,Gone');

  expect(res.status).toBe(status);
  const people = await t.db.select().from(openLmsDb.schema.users);
  const here = people.filter((row) => row.organisationId === org && row.id !== admin.id);
  expect(here.map((row) => row.email)).toEqual(added);
});
