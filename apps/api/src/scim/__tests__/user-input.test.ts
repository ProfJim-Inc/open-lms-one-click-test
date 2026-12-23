import { expect, it } from 'vitest';
import { GROUP_SCHEMA, USER_SCHEMA } from '../protocol.js';
import { userInput, userPatch } from '../user-input.js';

it('prefers a work email, then a primary address, then the first address or an email username', () => {
  const first = { value: 'first@example.test' };
  const primary = { value: 'primary@example.test', primary: true };
  const work = { value: 'work@example.test', type: 'WORK' };
  const read = (emails: object[]) => userInput({ userName: 'login@example.test', emails }).email;
  expect(read([first, primary, work])).toBe(work.value);
  expect(read([first, primary])).toBe(primary.value);
  expect(read([first])).toBe(first.value);
  expect(read([])).toBe('login@example.test');
});

it('uses a formatted name, accepts mixed-case booleans and preserves an explicit display name', () => {
  const start = userInput({
    userName: 'login@example.test',
    active: 'fAlSe',
    name: { formatted: 'Marie Curie' },
    displayName: 'Dr Curie',
  });
  expect(start.active).toBe(false);
  const changed = userPatch(start, {
    Operations: [
      { op: 'add', path: 'name.givenName', value: 'Marie' },
      { op: 'replace', path: 'urn:ietf:params:scim:schemas:core:2.0:User:active', value: 'True' },
      { op: 'add', path: 'emails', value: [{ type: 'work', value: 'new@example.test' }] },
    ],
  });
  expect(changed).toMatchObject({
    name: { formatted: 'Marie Curie', givenName: 'Marie' },
    displayName: 'Dr Curie',
    active: true,
    email: 'new@example.test',
  });
  expect(start.name).toEqual({ formatted: 'Marie Curie' });
});

it.each(['Marie Curie', ' Marie Curie '])(
  'preserves the stored display name "%s" verbatim on a name-only PATCH',
  (displayName) => {
    const start = userInput({ userName: 'marie@example.test', name: { formatted: 'Marie Curie' } });
    const changed = userPatch(
      { ...start, displayName },
      {
        Operations: [{ op: 'replace', path: 'name.formatted', value: 'Marie Skłodowska Curie' }],
      },
    );
    expect(changed).toMatchObject({ name: { formatted: 'Marie Skłodowska Curie' }, displayName });
  },
);

it('clears the structured name independently of the display name', () => {
  const start = userInput({
    userName: 'someone',
    name: { formatted: 'Someone' },
    emails: [{ value: 'someone@example.test' }],
  });
  expect(userPatch(start, { Operations: [{ op: 'remove', path: 'name' }] })).toMatchObject({
    name: null,
    displayName: 'Someone',
  });
});

it('rejects removal of the required email even if a later operation adds another', () => {
  const start = userInput({ userName: 'someone', emails: [{ value: 'someone@example.test' }] });
  expect(() =>
    userPatch(start, {
      Operations: [
        { op: 'remove', path: 'emails' },
        { op: 'add', path: 'emails', value: [{ value: 'other@example.test' }] },
      ],
    }),
  ).toThrow(expect.objectContaining({ status: 400, scimType: 'mutability' }));
});

it('replaces a filtered work email with a complex value or its scalar sub-attribute', () => {
  const start = userInput({ userName: 'login@example.test' });
  const path = 'emails[type eq "work"]';
  const value = { value: 'A@x.org', type: 'work', primary: true };
  const changed = userPatch(start, { Operations: [{ op: 'replace', path, value }] });
  expect(changed.email).toBe('a@x.org');
  expect(
    userPatch(changed, {
      Operations: [{ op: 'replace', path: `${path}.value`, value: 'b@x.org' }],
    }).email,
  ).toBe('b@x.org');
});

it('keeps the first occurrence of an email across adds, ignoring case and later type changes', () => {
  const start = userInput({ userName: 'work@example.test' });
  const changed = userPatch(start, {
    Operations: [
      { op: 'add', path: 'emails', value: [{ type: 'home', value: 'home@example.test' }] },
      { op: 'add', value: { emails: [{ type: 'work', value: 'HOME@example.test' }] } },
    ],
  });
  expect(changed.email).toBe('work@example.test');
});

it('keeps the sign-in email stable when the same email add is applied repeatedly', () => {
  const patch = {
    Operations: [
      {
        op: 'add',
        path: 'emails',
        value: [
          { type: 'work', value: 'login@example.test' },
          { type: 'work', value: 'other@example.test' },
        ],
      },
    ],
  };
  const once = userPatch(userInput({ userName: 'login@example.test' }), patch);
  const twice = userPatch(once, patch);
  const thrice = userPatch(twice, patch);
  expect([once.email, twice.email, thrice.email]).toEqual([
    'login@example.test',
    'login@example.test',
    'login@example.test',
  ]);
});

it('keeps a primary home address from replacing the stored sign-in email', () => {
  const start = userInput({ userName: 'login@example.test' });
  const patch = {
    Operations: [
      {
        op: 'add',
        path: 'emails',
        value: [{ type: 'home', value: 'home@example.test', primary: true }],
      },
    ],
  };
  expect(userPatch(userPatch(start, patch), patch).email).toBe('login@example.test');
});

it('replaces the email list and retains the replacement when adding a primary home address', () => {
  const start = userInput({ userName: 'login@example.test' });
  const work = { type: 'work', value: 'new@example.test' };
  const home = { type: 'home', value: 'home@example.test', primary: true };
  const changed = userPatch(start, {
    Operations: [
      { op: 'add', path: 'emails', value: [{ type: 'work', value: 'old@example.test' }] },
      { op: 'replace', path: 'emails', value: [work] },
      { op: 'add', path: 'emails', value: [home] },
    ],
  });
  expect(changed.email).toBe(work.value);
});

it('accepts only the User schema on a qualified User PATCH path', () => {
  const start = userInput({ userName: 'login@example.test' });
  const change = (schema: string) =>
    userPatch(start, {
      Operations: [{ op: 'replace', path: `${schema}:displayName`, value: 'Ada' }],
    });
  expect(change(USER_SCHEMA).displayName).toBe('Ada');
  expect(() => change(GROUP_SCHEMA)).toThrow(expect.objectContaining({ scimType: 'invalidPath' }));
});

it('merges a replacement of a complex name without dropping unmentioned parts', () => {
  const original = userInput({
    userName: 'ada@example.test',
    name: { givenName: 'Ada', familyName: 'Lovelace' },
  });
  expect(
    userPatch(original, {
      Operations: [{ op: 'replace', path: 'name', value: { givenName: 'Augusta' } }],
    }),
  ).toMatchObject({
    name: { givenName: 'Augusta', familyName: 'Lovelace' },
    displayName: 'Ada Lovelace',
  });
});

it('treats SCIM attribute names as case insensitive, but rejects ambiguous duplicates', () => {
  const person = userInput({
    userName: 'ada@example.test',
    Active: false,
    Emails: [{ VALUE: 'work@example.test' }],
  });
  expect(person).toMatchObject({ active: false, email: 'work@example.test' });
  expect(
    userPatch(person, { operations: [{ Op: 'Replace', Path: 'Active', Value: 'True' }] }).active,
  ).toBe(true);
  expect(() => userInput({ userName: 'ada@example.test', Active: false, active: true })).toThrow();
});
