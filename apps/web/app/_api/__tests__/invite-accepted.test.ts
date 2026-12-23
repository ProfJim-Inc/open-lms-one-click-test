// @vitest-environment node
import { INVITE_ACCEPTED } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { wasAccepted } from '../invite-accepted';

const notFound = (details?: unknown) => ({
  status: 404,
  body: { error: { code: 'not_found', message: 'accepted', ...(details ? { details } : {}) } },
});

describe('telling an accepted link apart', () => {
  it('reads it from the one detail the API adds to "no such link"', () => {
    expect(wasAccepted(notFound([INVITE_ACCEPTED]))).toBe(true);
    expect(wasAccepted(notFound([{ path: 'other', message: 'x' }, INVITE_ACCEPTED]))).toBe(true);
  });

  it.each([
    ['a link the API does not know, whatever its message says', notFound()],
    ['a detail about something else', notFound([{ path: 'invite', message: 'cancelled' }])],
    ['the same word under another path', notFound([{ path: 'account', message: 'accepted' }])],
    ['details it cannot read', notFound('accepted')],
    ['another refusal with the detail', { ...notFound([INVITE_ACCEPTED]), status: 409 }],
    [
      'another code with the detail',
      { status: 404, body: { error: { code: 'conflict', details: [INVITE_ACCEPTED] } } },
    ],
    ['a link that works', { status: 200, body: { email: 'ana@example.com' } }],
    ['a proxy page for 404', { status: 404, body: null }],
  ])('does not read it from %s', (_what, answer) => {
    expect(wasAccepted(answer)).toBe(false);
  });
});
