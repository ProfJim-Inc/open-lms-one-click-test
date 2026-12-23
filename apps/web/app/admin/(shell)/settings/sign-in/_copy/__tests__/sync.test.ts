import { describe, expect, it } from 'vitest';
import { nameOf, REVOKE, revokeLabel } from '../sync';

describe('what a token is called', () => {
  it('is its name, or that it has none', () => {
    expect(nameOf('Okta')).toBe('Okta');
    expect(nameOf(null)).toBe('No name');
  });

  // Speech input finds a button by the words on it (WCAG 2.5.3), so the name starts with them.
  it('starts the name of its revoke button with the words on the button', () => {
    expect(revokeLabel('Okta').startsWith(REVOKE.open)).toBe(true);
  });
});
