import { describe, expect, it } from 'vitest';
import { MyName, MyNameBody, PEOPLE_LIMITS } from '../people.js';

const accepts = (value: unknown): boolean => MyNameBody.safeParse(value).success;

describe('MyNameBody', () => {
  it('trims the name', () => {
    expect(MyNameBody.parse({ displayName: '  Ada L  ' })).toEqual({ displayName: 'Ada L' });
  });

  it('takes a name of the longest length and refuses one longer', () => {
    expect(accepts({ displayName: 'a'.repeat(PEOPLE_LIMITS.displayName) })).toBe(true);
    expect(accepts({ displayName: 'a'.repeat(PEOPLE_LIMITS.displayName + 1) })).toBe(false);
  });

  it('keeps the joiners some languages are written with', () => {
    expect(accepts({ displayName: 'علی\u200Cرضا' })).toBe(true);
  });

  it.each([
    ['nothing', {}],
    ['an empty name', { displayName: '   ' }],
    ['no name at all', { displayName: null }],
    ['a name with a line break', { displayName: 'Ada\nAdmin' }],
    ['a name nobody can see', { displayName: '\u200B' }],
    ['a name that turns the text after it', { displayName: 'Ada\u202E' }],
    ['an email beside the name', { displayName: 'Ada', email: 'ada@example.test' }],
    ['a role beside the name', { displayName: 'Ada', roles: ['admin'] }],
    ['the id of a person beside the name', { displayName: 'Ada', id: 'someone' }],
  ])('refuses %s', (_what, value) => {
    expect(accepts(value)).toBe(false);
  });
});

describe('MyName', () => {
  it('may say that nobody has given a name yet', () => {
    const name = { displayName: null, canChange: true };
    expect(MyName.parse(name)).toEqual(name);
  });
});
