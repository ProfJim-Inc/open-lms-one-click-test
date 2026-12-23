import { describe, expect, it } from 'vitest';
import {
  ListedPerson,
  NewPersonBody,
  PEOPLE_LIMITS,
  PeoplePage,
  PeopleQuery,
  Person,
  PersonChangesBody,
  PersonParams,
  PersonRoleParams,
} from '../people.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const PLAIN_ID = '11111111-1111-1111-1111-111111111111';
const ok = (schema: { safeParse: (value: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('NewPersonBody', () => {
  const body = { email: 'ada@example.test', displayName: 'Ada' };

  it('trims and lower-cases the email and trims the name', () => {
    expect(NewPersonBody.parse({ email: '  Ada@Example.TEST ', displayName: '  Ada L  ' })).toEqual(
      { email: 'ada@example.test', displayName: 'Ada L' },
    );
  });

  it.each([
    ['no email', { displayName: 'Ada' }],
    ['no name', { email: 'ada@example.test' }],
    ['something that is not an email', { ...body, email: 'ada at example' }],
    ['an email with a control character', { ...body, email: 'a\u0000da@example.test' }],
    ['an empty name', { ...body, displayName: '   ' }],
    ['a name with a NUL', { ...body, displayName: 'A\u0000da' }],
    ['a name with a line break', { ...body, displayName: 'Ada\nAdmin' }],
    ['a field it does not know', { ...body, status: 'active' }],
  ])('refuses %s', (_what, value) => {
    expect(ok(NewPersonBody, value)).toBe(false);
  });

  it('takes a name of 200 characters and refuses 201', () => {
    expect(ok(NewPersonBody, { ...body, displayName: 'a'.repeat(200) })).toBe(true);
    expect(ok(NewPersonBody, { ...body, displayName: 'a'.repeat(201) })).toBe(false);
  });

  it('takes an email of 254 characters and refuses 255', () => {
    const email = (length: number) => `${'a'.repeat(length - 13)}@example.test`;
    expect(ok(NewPersonBody, { ...body, email: email(254) })).toBe(true);
    expect(ok(NewPersonBody, { ...body, email: email(255) })).toBe(false);
  });

  it('keeps the limits it enforces where the web app can read them', () => {
    expect(PEOPLE_LIMITS).toMatchObject({ displayName: 200, email: 254 });
  });
});

describe('PersonChangesBody', () => {
  it.each([[{ displayName: 'Ada' }], [{ email: 'ada@example.test' }]])('takes %o', (value) => {
    expect(PersonChangesBody.parse(value)).toEqual(value);
  });

  it('refuses a change of nothing', () => {
    expect(ok(PersonChangesBody, {})).toBe(false);
  });

  it.each(['status', 'roles', 'id', 'externalId'])('refuses to change %s', (field) => {
    expect(ok(PersonChangesBody, { displayName: 'Ada', [field]: 'x' })).toBe(false);
  });
});

describe('PeopleQuery', () => {
  it('gives a page of 50 when no size is asked for', () => {
    expect(PeopleQuery.parse({})).toEqual({ limit: 50 });
  });

  it('reads the size from the query string', () => {
    expect(PeopleQuery.parse({ limit: '20' }).limit).toBe(20);
  });

  it.each(['0', '101', '-1', '2.5', 'many', '', ['10', '20']])('refuses a size of %o', (limit) => {
    expect(ok(PeopleQuery, { limit })).toBe(false);
  });

  it('takes a size of 100, the largest', () => {
    expect(PeopleQuery.parse({ limit: '100' }).limit).toBe(PEOPLE_LIMITS.pageSize);
  });

  it('trims the search', () => {
    expect(PeopleQuery.parse({ q: '  ada ' }).q).toBe('ada');
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['longer than 100 characters', 'a'.repeat(101)],
    ['holding a NUL', 'ad\u0000a'],
    ['given twice', ['a', 'b']],
  ])('refuses a search that is %s', (_what, q) => {
    expect(ok(PeopleQuery, { q })).toBe(false);
  });

  it.each([
    ['status', 'gone'],
    ['role', 'superuser'],
    ['role', 'constructor'],
  ])('refuses a %s of %s', (field, value) => {
    expect(ok(PeopleQuery, { [field]: value })).toBe(false);
  });

  it('takes each known status and role', () => {
    expect(ok(PeopleQuery, { status: 'deactivated', role: 'it_admin' })).toBe(true);
  });

  it('refuses a cursor longer than any it hands out', () => {
    expect(ok(PeopleQuery, { cursor: 'a'.repeat(PEOPLE_LIMITS.cursor + 1) })).toBe(false);
  });
});

describe('params', () => {
  it('reads an id in any case as the lower-case id', () => {
    expect(PersonParams.parse({ id: ID.toUpperCase() })).toEqual({ id: ID });
  });

  it('refuses an id that is not a uuid', () => {
    expect(ok(PersonParams, { id: 'me' })).toBe(false);
  });

  it('takes any id Postgres can hold, not only random ones', () => {
    expect(ok(PersonParams, { id: PLAIN_ID })).toBe(true);
  });

  it.each(['superuser', 'learner', 'IT_ADMIN', '__proto__'])('refuses the role %s', (role) => {
    expect(ok(PersonRoleParams, { id: ID, role })).toBe(false);
  });

  it('takes a role from the list', () => {
    expect(PersonRoleParams.parse({ id: ID, role: 'manager' })).toEqual({
      id: ID,
      role: 'manager',
    });
  });
});

describe('Person', () => {
  const person = {
    id: ID,
    email: 'ada@example.test',
    displayName: null,
    status: 'invited',
    hasSignedIn: false,
    source: 'manual',
    roles: [{ role: 'admin', sources: ['manual', 'scim'] }],
    createdAt: '2026-12-21T10:00:00.000Z',
    updatedAt: '2026-12-21T10:00:00.000Z',
    deactivatedAt: null,
    invite: null,
  };

  it('accepts a person without a name', () => {
    expect(Person.parse(person)).toEqual(person);
  });

  it('accepts any id Postgres can hold, not only random ones', () => {
    expect(ok(Person, { ...person, id: PLAIN_ID })).toBe(true);
    expect(ok(Person, { ...person, id: 'not-an-id' })).toBe(false);
  });

  it('accepts a stored role that is no longer in the list', () => {
    const old = { ...person, roles: [{ role: 'learner', sources: ['manual'] }] };
    expect(ok(Person, old)).toBe(true);
  });

  it('drops a field the shape does not name, such as the sign-in id', () => {
    expect(Person.parse({ ...person, externalId: 'subject-1' })).toEqual(person);
  });

  it('carries the link an invited person holds', () => {
    const invite = {
      sentAt: '2026-12-21T10:00:00.000Z',
      expiresAt: '2026-12-28T10:00:00.000Z',
      sendCount: 2,
      mail: 'sent',
    };
    expect(Person.parse({ ...person, invite })).toEqual({ ...person, invite });
  });

  it('refuses a person that does not say whether they hold an invite', () => {
    const { invite: _invite, ...without } = person;
    expect(ok(Person, without)).toBe(false);
  });

  it('pages as a list and the cursor of the next page, if any', () => {
    const listed = { ...person, teams: { items: [], total: 0 }, learning: null };
    expect(ok(PeoplePage, { items: [listed], nextCursor: null })).toBe(true);
    expect(ok(PeoplePage, { items: [listed] })).toBe(false);
  });

  it('lists a person with their teams and how far they are', () => {
    const listed = {
      ...person,
      teams: { items: [{ id: ID, name: 'Sales' }], total: 4 },
      learning: { given: 6, done: 5, lastActiveAt: '2026-12-01T10:00:00.000Z' },
    };
    expect(ListedPerson.parse(listed)).toEqual(listed);
    expect(ok(ListedPerson, person)).toBe(false);
    expect(ok(ListedPerson, { ...listed, learning: { given: 6, done: 5 } })).toBe(false);
  });
});
