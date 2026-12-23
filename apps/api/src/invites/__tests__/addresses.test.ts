import { describe, expect, it } from 'vitest';
import { readAddresses } from '../addresses.js';

describe('readAddresses', () => {
  it('keeps the order, and reads an address the way adding a person does', () => {
    expect(readAddresses([' Ada@Example.com ', 'grace@example.com'])).toEqual([
      { typed: 'Ada@Example.com', email: 'ada@example.com' },
      { typed: 'grace@example.com', email: 'grace@example.com' },
    ]);
  });

  it('counts an address once, however it was typed', () => {
    expect(readAddresses(['ada@example.com', 'ADA@example.com ', 'ada@example.com'])).toEqual([
      { typed: 'ada@example.com', email: 'ada@example.com' },
    ]);
  });

  it('drops an entry of nothing or of space', () => {
    expect(readAddresses(['', '   ', '\t'])).toEqual([]);
  });

  it.each(['ada', 'ada@', '@example.com', 'ada example.com', `${'a'.repeat(250)}@example.com`])(
    'gives %s back as typed, without an address',
    (typed) => {
      expect(readAddresses([typed])).toEqual([{ typed }]);
    },
  );

  it('counts the same thing that is not an address once too', () => {
    expect(readAddresses(['nobody', 'nobody'])).toEqual([{ typed: 'nobody' }]);
  });
});
