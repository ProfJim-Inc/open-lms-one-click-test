import { ErrorBody } from '@open-lms/contracts';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startIdentityProvider,
  type FakeIdentityProvider,
} from '../../__tests__/identity-provider.js';
import { assistantApp, assistantToken } from './assistant-app.js';
import { rpc } from './mcp-client.js';

let idp: FakeIdentityProvider;
let t: OpenTestDb;
let org: string;
let n = 0;

beforeAll(async () => {
  idp = await startIdentityProvider();
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});
afterAll(async () => {
  await idp.close();
  await t.close();
});

async function invited() {
  n += 1;
  const email = `invited-${n}@example.test`;
  return { email, subject: `assistant-subject-${n}`, id: await seedPerson(t.db, org, { email }) };
}

const personRow = (id: string) =>
  t.db.query.users.findFirst({ where: (person, { eq }) => eq(person.id, id) });

const whoAmI = (token: string) =>
  rpc(assistantApp(t.db, idp), token, 'tools/call', { name: 'get_current_user', arguments: {} });

describe('an invited person whose first token comes from an assistant', () => {
  it('is linked by the verified email in the token and served', async () => {
    const person = await invited();
    const res = await whoAmI(await assistantToken(idp, person.subject, person.email));
    expect(res.status).toBe(200);
    expect(res.body.result.isError).toBeFalsy();
    expect(JSON.parse(res.body.result.content[0].text).id).toBe(person.id);
    expect(await personRow(person.id)).toMatchObject({
      status: 'active',
      externalId: person.subject,
    });
  });

  it('is turned away and stays invited when the token carries no email', async () => {
    const person = await invited();
    const res = await whoAmI(await assistantToken(idp, person.subject));
    expect(res.status).toBe(403);
    expect(ErrorBody.parse(res.body).error.code).toBe('not_registered');
    expect(await personRow(person.id)).toMatchObject({ status: 'invited', externalId: null });
  });
});
