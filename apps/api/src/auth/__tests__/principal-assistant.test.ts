import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditAbout, roleRowsOf, seedMappedRole } from '../../__tests__/mapped-role.js';
import { loadAssistantPrincipal, loadPrincipal } from '../principal.js';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});
afterAll(() => t.close());

const withoutGroups = (subject: string) => ({
  subject,
  emailVerified: false,
  assistantClient: 'claude' as const,
});

describe('loadAssistantPrincipal', () => {
  it('reads a role held through a sign-in group from the stored rows', async () => {
    const person = await seedMappedRole(t.db, org, 'author');

    const principal = await loadAssistantPrincipal(t.db, withoutGroups(person.subject));

    expect(principal).toMatchObject({ id: person.userId, roles: ['author'] });
    expect(principal.permissions).toContain('courses.manage');
  });

  it('leaves the role rows as they were when the claims carry no groups', async () => {
    const person = await seedMappedRole(t.db, org, 'author');
    const before = await roleRowsOf(t.db, person.userId);

    await loadAssistantPrincipal(t.db, withoutGroups(person.subject));

    expect(await roleRowsOf(t.db, person.userId)).toEqual(before);
  });

  it('writes no audit record when the claims carry no groups', async () => {
    const person = await seedMappedRole(t.db, org, 'author');
    const before = await auditAbout(t.db, person.userId);

    await loadAssistantPrincipal(t.db, withoutGroups(person.subject));

    expect(await auditAbout(t.db, person.userId)).toEqual(before);
  });

  it('gives no mapped role even when the claims name its group', async () => {
    const person = await seedMappedRole(t.db, org, 'author');
    await loadPrincipal(t.db, withoutGroups(person.subject));
    const claims = { ...withoutGroups(person.subject), groups: [person.groupPath] };

    const principal = await loadAssistantPrincipal(t.db, claims);

    expect(principal.roles).toEqual([]);
    expect(await roleRowsOf(t.db, person.userId)).toEqual([]);
  });

  it('links an invited person by the verified email in the claims', async () => {
    const email = 'assistant-first@example.test';
    const id = await seedPerson(t.db, org, { email });

    const principal = await loadAssistantPrincipal(t.db, {
      subject: 'assistant-first-subject',
      assistantClient: 'claude',
      email,
      emailVerified: true,
    });

    expect(principal.id).toBe(id);
  });
});

describe('loadPrincipal, for a web token', () => {
  it('still withdraws a mapped role when the claims carry no groups', async () => {
    const person = await seedMappedRole(t.db, org, 'author');

    const principal = await loadPrincipal(t.db, withoutGroups(person.subject));

    expect(principal.roles).toEqual([]);
    expect(await roleRowsOf(t.db, person.userId)).toEqual([]);
  });
});
