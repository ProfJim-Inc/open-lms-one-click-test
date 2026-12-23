import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startIdentityProvider,
  type FakeIdentityProvider,
} from '../../__tests__/identity-provider.js';
import { auditAbout, roleRowsOf, seedMappedRole } from '../../__tests__/mapped-role.js';
import { assistantApp, assistantToken } from './assistant-app.js';
import { rpc } from './mcp-client.js';

let idp: FakeIdentityProvider;
let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  idp = await startIdentityProvider();
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});
afterAll(async () => {
  await idp.close();
  await t.close();
});

// An assistant token carries no groups: only the web client has the groups mapper in the realm.
async function whoAmI(subject: string) {
  const token = await assistantToken(idp, subject);
  return rpc(assistantApp(t.db, idp), token, 'tools/call', {
    name: 'get_current_user',
    arguments: {},
  });
}

describe('a person who holds a role through a sign-in group, calling a tool on /mcp', () => {
  it('keeps the role rows the web sign-in gave them', async () => {
    const person = await seedMappedRole(t.db, org, 'author');
    const before = await roleRowsOf(t.db, person.userId);
    expect(before).toMatchObject([{ role: 'author' }]);

    expect((await whoAmI(person.subject)).status).toBe(200);

    expect(await roleRowsOf(t.db, person.userId)).toEqual(before);
  });

  it('gets no new audit record about their roles', async () => {
    const person = await seedMappedRole(t.db, org, 'author');
    const before = await auditAbout(t.db, person.userId);
    expect(before).toMatchObject([{ action: 'role.given' }]);

    expect((await whoAmI(person.subject)).status).toBe(200);

    expect(await auditAbout(t.db, person.userId)).toEqual(before);
  });

  it('is served with the role they hold through the group', async () => {
    const person = await seedMappedRole(t.db, org, 'author');

    const res = await whoAmI(person.subject);

    expect(JSON.parse(res.body.result.content[0].text).roles).toEqual(['author']);
  });
});
