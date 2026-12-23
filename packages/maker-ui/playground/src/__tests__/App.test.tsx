import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { groupFromHash } from '../useHashGroup';

const GROUPS = ['Foundations', 'Motion'] as const;

const setHash = (hash: string): void => {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
};
const heading = (): string => screen.getByRole('heading', { level: 1 }).textContent ?? '';

afterEach(() => {
  window.location.hash = '';
  vi.restoreAllMocks();
});

describe('groupFromHash', () => {
  it('selects the group named by the hash', () => {
    expect(groupFromHash('#Motion', GROUPS)).toBe('Motion');
  });

  it.each(['', '#', '#Nope', '#%'])('falls back to the first group for %j', (hash) => {
    expect(groupFromHash(hash, GROUPS)).toBe('Foundations');
  });

  it('falls back to Foundations when there are no groups', () => {
    expect(groupFromHash('#Motion', [])).toBe('Foundations');
  });
});

describe('playground App navigation', () => {
  it('opens the hashed group and follows back and forward hash changes', () => {
    window.location.hash = '#Motion';
    render(<App />);
    expect(heading()).toBe('Motion');
    setHash('#Foundations');
    expect(heading()).toBe('Foundations');
    setHash('#Motion');
    expect(heading()).toBe('Motion');
  });

  it('opens the first group for a malformed hash', () => {
    window.location.hash = '#%';
    render(<App />);
    expect(heading()).toBe('Foundations');
  });

  it('writes the chosen group to the hash from the side nav', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Motion/ }));
    expect(window.location.hash).toBe('#Motion');
  });

  it('removes its hashchange listener on unmount', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    render(<App />).unmount();
    expect(remove).toHaveBeenCalledWith('hashchange', expect.any(Function));
  });
});

describe('playground App toggles', () => {
  it('turns reduced motion static across the previews', () => {
    window.location.hash = '#Motion';
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Reduced motion/ }));
    const motions = Array.from(document.querySelectorAll('[data-motion]')).map((el) =>
      el.getAttribute('data-motion'),
    );
    expect(motions.length).toBeGreaterThan(0);
    expect(motions.every((m) => m === 'static' || m === 'none')).toBe(true);
  });

  it('flips the pressed state of simulated loading', () => {
    render(<App />);
    const toggle = screen.getByRole('button', { name: /^Simulate loading/ });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });
});
