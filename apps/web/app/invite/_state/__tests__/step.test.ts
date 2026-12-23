// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { OpenedInvite } from '../../../_api/open-invite';
import { stepOf } from '../step';

const INVITE = { organisationName: 'Northwind', email: 'ana@example.com', landing: '/' } as const;
const open = (account?: 'none' | 'needs_password' | 'ready'): OpenedInvite => ({
  kind: 'open',
  invite: { ...INVITE, ...(account ? { account } : {}) },
});

describe('which step the page behind an invite link shows', () => {
  it('asks for a first password when the account made with the invite has none', () => {
    expect(stepOf(open('needs_password'))).toBe('password');
  });

  it.each([
    ['has a password', open('ready')],
    ['is not made by this install', open('none')],
    ['is not mentioned by an API from before it was added', open()],
  ])('goes straight on to sign-in when the account %s', (_what, opened) => {
    expect(stepOf(opened)).toBe('continue');
  });

  it.each([
    ['joined', { kind: 'joined' }],
    ['invalid', { kind: 'invalid' }],
    ['unavailable', { kind: 'unavailable' }],
  ] as const)('shows the "%s" page for a link that is', (step, opened) => {
    expect(stepOf(opened)).toBe(step);
  });
});
