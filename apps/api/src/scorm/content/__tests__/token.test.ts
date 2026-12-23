import { expect, it } from 'vitest';
import { hashOfSent, newToken } from '../token.js';

it('looks a launch up by the hash of its token', () => {
  const { token, tokenHash } = newToken();
  expect(hashOfSent(token)).toBe(tokenHash);
});

it.each(['', 'short', 'a'.repeat(42), 'a'.repeat(44), `${'a'.repeat(42)}.`, ['a'.repeat(43)]])(
  'looks nothing up for what cannot be a token: %j',
  (sent) => {
    expect(hashOfSent(sent)).toBeUndefined();
  },
);
