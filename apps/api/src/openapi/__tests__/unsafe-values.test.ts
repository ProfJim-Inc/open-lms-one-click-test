import { describe, expect, it } from 'vitest';
import { unsafeValues } from './unsafe-values.js';

const inExample = (value: unknown) =>
  unsafeValues({ schema: { type: 'string', examples: [value] } });

// Put together here so the repository's secret scan does not take them for real ones.
const SIGNED = ['eyJhbGciOiJSUzI1NiJ9', 'eyJzdWIiOiIxIn0', 'c2lnbmF0dXJl'].join('.');
const LONG = ['sk', 'live', '0123456789abcdef'.repeat(2)].join('_');

describe('a value that could be taken for the real thing', () => {
  it.each([
    ['an address at a real-looking domain', 'pat@northwind-traders.com'],
    ['an address inside a sentence', 'write to pat@corp.internal today'],
    ['a signed token', SIGNED],
    ['a bearer header', 'Bearer abcdef123456'],
    ['a long key', LONG],
  ])('is found: %s', (_case, value) => {
    expect(inExample(value)).toEqual([value]);
  });

  it.each([
    ['an address at a reserved domain', 'ada@example.com'],
    ['an address at a reserved ending', 'ada@sample.example.test'],
    ['an id', '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01'],
    ['a word', 'people.read'],
    ['a number', 20],
  ])('is not raised by %s', (_case, value) => {
    expect(inExample(value)).toEqual([]);
  });

  it.each(['example', 'examples', 'default', 'const', 'enum'])('is looked for under %s', (key) => {
    const value = 'pat@northwind-traders.com';
    expect(unsafeValues({ [key]: key === 'enum' || key === 'examples' ? [value] : value })).toEqual(
      [value],
    );
  });

  it('is found inside an example that is an object', () => {
    expect(unsafeValues({ example: { person: { email: 'pat@corp.internal' } } })).toEqual([
      'pat@corp.internal',
    ]);
  });

  it('is not looked for in a pattern, which may hold an @', () => {
    expect(unsafeValues({ type: 'string', pattern: '^[a-z]+@corp.internal$' })).toEqual([]);
  });
});
