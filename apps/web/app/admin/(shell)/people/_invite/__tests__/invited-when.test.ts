import { describe, expect, it } from 'vitest';
import { clockTime, exactDate, inviteLine, isExpired, sinceInvited } from '../invited-when';

const NOW = new Date('2026-12-21T12:00:00.000Z');
const before = (ms: number): string => new Date(NOW.getTime() - ms).toISOString();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('how long ago an invite was sent', () => {
  it.each([
    [0, 'just now'],
    [59_000, 'just now'],
    [MINUTE, '1 minute ago'],
    [5 * MINUTE, '5 minutes ago'],
    [59 * MINUTE, '59 minutes ago'],
    [HOUR, '1 hour ago'],
    [23 * HOUR, '23 hours ago'],
    [DAY, 'yesterday'],
    [3 * DAY, '3 days ago'],
    [29 * DAY, '29 days ago'],
    // A clock a little behind the server's must not say "in 2 minutes".
    [-2 * MINUTE, 'just now'],
  ])('%i ms ago reads "%s"', (ms, text) => {
    expect(sinceInvited(before(ms), NOW)).toBe(text);
  });

  it('gives the date itself once it is a month or more', () => {
    expect(sinceInvited(before(30 * DAY), NOW)).toBe('on 21 Nov 2026');
    expect(sinceInvited('2025-06-01T09:00:00.000Z', NOW)).toBe('on 1 Jun 2025');
  });

  it('says nothing it cannot work out', () => {
    expect(sinceInvited('not a date', NOW)).toBe('');
  });
});

describe('the exact date', () => {
  it('is the day and the time, in UTC where the clock is not known', () => {
    expect(exactDate('2026-12-18T09:05:00.000Z', 'UTC')).toBe('18 Dec 2026, 09:05 UTC');
  });

  it('is on the reader’s own clock in the browser', () => {
    expect(exactDate('2026-12-18T09:05:00.000Z', 'Asia/Kolkata')).toBe('18 Dec 2026, 14:35');
  });
});

describe('a link that ran out', () => {
  it.each([
    ['2026-12-21T11:59:59.000Z', true],
    ['2026-12-21T12:00:00.000Z', true],
    ['2026-12-21T12:00:01.000Z', false],
  ])('one that works until %s has run out: %s', (expiresAt, expired) => {
    expect(isExpired(expiresAt, NOW)).toBe(expired);
  });
});

describe('a time to wait until', () => {
  it('is said to the second', () => {
    expect(clockTime('2026-12-21T12:00:42.000Z', 'UTC')).toBe('12:00:42');
  });
});

describe('the line a list row says about an invite', () => {
  const invite = (
    mail: 'sent' | 'failed' | 'not_configured',
    expiresAt = '2026-12-25T09:05:00.000Z',
  ) => ({
    sentAt: '2026-12-18T09:05:00.000Z',
    expiresAt,
    mail,
  });

  it.each([
    ['sent', { text: 'Invited 3 days ago', exact: 'Sent 18 Dec 2026, 09:05 UTC', problem: false }],
    [
      'failed',
      {
        text: 'Invite email failed',
        exact: 'The invite email could not be sent. Link made 18 Dec 2026, 09:05 UTC.',
        problem: true,
      },
    ],
    [
      'not_configured',
      {
        text: 'Invite not emailed',
        exact:
          'Email configuration is not set up, so no invite was emailed. Link made 18 Dec 2026, 09:05 UTC.',
        problem: true,
      },
    ],
  ] as const)('says how the mail went: %s', (mail, line) => {
    expect(inviteLine(invite(mail), NOW)).toEqual(line);
  });

  it.each(['sent', 'failed', 'not_configured'] as const)(
    'says the link ran out, whatever became of the mail (%s)',
    (mail) => {
      expect(inviteLine(invite(mail, '2026-12-20T09:05:00.000Z'), NOW)).toEqual({
        text: 'Invite expired',
        exact: 'Sent 18 Dec 2026, 09:05 UTC. Link ran out 20 Dec 2026, 09:05 UTC.',
        problem: true,
      });
    },
  );
});
