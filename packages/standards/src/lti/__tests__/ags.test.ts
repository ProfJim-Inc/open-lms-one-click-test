import { describe, expect, it } from 'vitest';
import { LineItemQuery, readScore, scoreOutcome } from '../ags.js';

const score = {
  userId: 'subject-1',
  scoreGiven: 83,
  scoreMaximum: 100,
  comment: 'Strong close',
  timestamp: '2026-12-22T10:00:00.123456+00:00',
  activityProgress: 'Completed',
  gradingProgress: 'FullyGraded',
};

describe('readScore', () => {
  it('reads a score as the grade service sends it, keeping the timestamp as written', () => {
    expect(readScore(score)).toEqual({ ok: true, score });
  });

  it('keeps extensions out and accepts a score above the maximum, as extra credit', () => {
    const result = readScore({ ...score, scoreGiven: 110, 'https://x.test/ext': 1 });
    expect(result).toEqual({ ok: true, score: { ...score, scoreGiven: 110 } });
  });

  it('accepts a progress report with no score', () => {
    const { scoreGiven: _g, scoreMaximum: _m, comment: _c, ...bare } = score;
    expect(
      readScore({ ...bare, activityProgress: 'Started', gradingProgress: 'NotReady' }),
    ).toMatchObject({ ok: true });
  });

  it('cuts a long comment rather than refusing the score', () => {
    const result = readScore({ ...score, comment: 'c'.repeat(5000) });
    expect(result.ok && result.score.comment).toHaveLength(4000);
  });

  it.each([
    ['a given score without a maximum', { scoreMaximum: undefined }],
    ['a maximum of zero', { scoreMaximum: 0 }],
    ['a negative score', { scoreGiven: -1 }],
    ['a score that is not a number', { scoreGiven: '83' }],
    ['no user', { userId: '' }],
    ['no timestamp', { timestamp: undefined }],
    ['a timestamp without its offset', { timestamp: '2026-12-22T10:00:00' }],
    ['a timestamp in the year 0', { timestamp: '0000-12-22T10:00:00Z' }],
    ['an offset no clock has', { timestamp: '2026-12-22T10:00:00+23:59' }],
    ['an offset just past the furthest', { timestamp: '2026-12-22T10:00:00-14:01' }],
    ['an endless timestamp', { timestamp: `2026-12-22T10:00:00.${'1'.repeat(200)}Z` }],
    ['a NUL in the comment', { comment: 'Strong\u0000close' }],
    ['a NUL past where the comment is cut', { comment: `${'c'.repeat(4000)}\u0000` }],
    ['a NUL in the user', { userId: 'subject\u0000' }],
    ['a share too large for a number', { scoreGiven: 1e300, scoreMaximum: 1e-300 }],
    ['an unknown activity', { activityProgress: 'Done' }],
    ['an unknown grading state', { gradingProgress: 'Graded' }],
  ])('refuses %s', (_name, change) => {
    expect(readScore({ ...score, ...change })).toMatchObject({ ok: false });
  });

  it.each([
    '2026-12-22T10:00:00Z',
    '2026-12-22T10:00:00+14:00',
    '2026-12-22T10:00:00-12:00',
    '2026-12-22T10:00:00.123456789+05:45',
  ])('accepts the time %s', (timestamp) => {
    expect(readScore({ ...score, timestamp }).ok).toBe(true);
  });

  it('refuses what is not an object', () => {
    expect(readScore([score])).toMatchObject({ ok: false });
    expect(readScore(null)).toMatchObject({ ok: false });
  });
});

describe('scoreOutcome', () => {
  const read = (change: object) => {
    const result = readScore({ ...score, ...change });
    if (!result.ok) {
      throw new Error('bad test score');
    }
    return scoreOutcome(result.score);
  };

  it('completes only on Completed', () => {
    expect(read({}).completed).toBe(true);
    for (const activity of ['Initialized', 'Started', 'InProgress', 'Submitted']) {
      expect(read({ activityProgress: activity }).completed).toBe(false);
    }
  });

  it('gives the score as a share of the maximum, and says when grading is final', () => {
    expect(read({})).toEqual({ completed: true, scoreScaled: 0.83, final: true });
    expect(read({ scoreGiven: 1, scoreMaximum: 3 }).scoreScaled).toBe(0.333333333333);
    expect(read({ gradingProgress: 'Pending' }).final).toBe(false);
    expect(read({ scoreGiven: undefined, scoreMaximum: undefined }).scoreScaled).toBeNull();
  });
});

describe('LineItemQuery', () => {
  it('reads the filters of a line item container request', () => {
    expect(LineItemQuery.parse({ resource_link_id: 'c', tag: 't', limit: '5' })).toEqual({
      resource_link_id: 'c',
      tag: 't',
      limit: 5,
    });
    expect(LineItemQuery.safeParse({ limit: '0' }).success).toBe(false);
    expect(LineItemQuery.safeParse({ limit: '1001' }).success).toBe(false);
  });
});
