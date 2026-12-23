import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { When } from '../When';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 22, 18, 0));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('when something was changed', () => {
  it.each([
    ['only the time today', new Date(2026, 11, 22, 9, 5), '09:05'],
    ['the day this year', new Date(2026, 10, 2, 16, 6), '2 Nov, 16:06'],
    ['the year before that', new Date(2025, 11, 31, 0, 7), '31 Dec 2025, 00:07'],
  ])('says %s', (_what, moment, text) => {
    render(<When at={moment.toISOString()} />);
    expect(screen.getByRole('time').textContent).toBe(text);
  });
});
