import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderMaker } from '../../__tests__/helpers/render';
import { RouteProgress } from '../RouteProgress';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('RouteProgress (the thin top bar while a page change waits on the server)', () => {
  it('draws nothing for a page change faster than 150ms', () => {
    const { rerender } = renderMaker(<RouteProgress pending label="Loading page" />);
    act(() => vi.advanceTimersByTime(100));
    rerender(<RouteProgress pending={false} label="Loading page" />);
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows an announced bar once the wait passes 150ms', () => {
    renderMaker(<RouteProgress pending label="Loading page" />);
    act(() => vi.advanceTimersByTime(150));
    const bar = screen.getByRole('status', { name: 'Loading page' });
    expect(bar).toHaveAttribute('data-presence', 'shown');
  });

  it('fades out when the page arrives, then leaves the DOM', () => {
    const { rerender } = renderMaker(<RouteProgress pending label="Loading page" />);
    act(() => vi.advanceTimersByTime(150));
    rerender(<RouteProgress pending={false} label="Loading page" />);
    expect(screen.getByRole('status')).toHaveAttribute('data-presence', 'leaving');
    // The run finishes to 100% and fades before it leaves.
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(20));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
