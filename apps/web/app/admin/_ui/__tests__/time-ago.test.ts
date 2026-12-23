// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { timeAgo } from '../time-ago';

describe('how long ago', () => {
  const NOW = new Date(2026, 11, 22, 15, 0);
  const before = (minutes: number): string =>
    new Date(NOW.getTime() - minutes * 60_000).toISOString();

  it.each([
    [0, 'Just now'],
    [-3, 'Just now'],
    [1, '1 min ago'],
    [59, '59 min ago'],
    [60, '1 h ago'],
    [14 * 60, '14 h ago'],
    [16 * 60, 'Yesterday'],
    [38 * 60, 'Yesterday'],
    [40 * 60, '20 Dec'],
    [366 * 24 * 60, '21 Dec 2025'],
  ])('%i minutes back: %s', (minutes, expected) => {
    expect(timeAgo(before(minutes), NOW)).toBe(expected);
  });
});
