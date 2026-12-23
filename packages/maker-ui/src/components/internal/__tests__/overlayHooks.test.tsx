import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useRef } from 'react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEscapeKey } from '../useEscapeKey';
import { useLayer } from '../useLayer';
import { useOutsideClick } from '../useOutsideClick';
import { usePresence } from '../usePresence';
import { useReturnFocus } from '../useReturnFocus';
import { useScrollLock } from '../useScrollLock';

afterEach(() => {
  vi.useRealTimers();
});

describe('useScrollLock', () => {
  it('locks body scroll and counts nested locks', () => {
    const first = renderHook(({ on }) => useScrollLock(on), { initialProps: { on: true } });
    const second = renderHook(() => useScrollLock(true));
    expect(document.body.style.overflow).toBe('hidden');
    second.unmount();
    expect(document.body.style.overflow).toBe('hidden');
    first.rerender({ on: false });
    expect(document.body.style.overflow).toBe('');
  });
});

describe('useEscapeKey', () => {
  it('fires on Escape while active and the gate allows it', () => {
    const onEscape = vi.fn();
    let top = true;
    renderHook(() => useEscapeKey({ active: true, onEscape, when: () => top }));
    fireEvent.keyDown(document, { key: 'Enter' });
    fireEvent.keyDown(document, { key: 'Escape' });
    top = false;
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('ignores an Escape another handler already took', () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey({ active: true, onEscape }));
    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    event.preventDefault();
    document.dispatchEvent(event);
    expect(onEscape).not.toHaveBeenCalled();
  });
});

describe('useLayer', () => {
  it('reports the most recently opened layer as top', () => {
    const lower = renderHook(() => useLayer(true));
    const upper = renderHook(({ on }) => useLayer(on), { initialProps: { on: true } });
    expect(upper.result.current()).toBe(true);
    expect(lower.result.current()).toBe(false);
    upper.rerender({ on: false });
    expect(lower.result.current()).toBe(true);
    lower.unmount();
  });
});

function Outside({ onOutside }: { onOutside: () => void }): JSX.Element {
  const inside = useRef<HTMLDivElement>(null);
  useOutsideClick({ active: true, inside: [inside], onOutside });
  return (
    <>
      <div ref={inside}>Inside</div>
      <div>Elsewhere</div>
    </>
  );
}

describe('useOutsideClick', () => {
  it('fires only for pointer-downs outside the inside elements', () => {
    const onOutside = vi.fn();
    render(<Outside onOutside={onOutside} />);
    fireEvent.pointerDown(screen.getByText('Inside'));
    expect(onOutside).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByText('Elsewhere'));
    expect(onOutside).toHaveBeenCalledTimes(1);
  });
});

function Returner({ active }: { active: boolean }): JSX.Element {
  useReturnFocus({ active });
  return <button type="button">Inside</button>;
}

describe('useReturnFocus', () => {
  it('returns focus to what had it when the overlay opened', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    const { rerender } = render(<Returner active />);
    screen.getByRole('button', { name: 'Inside' }).focus();
    rerender(<Returner active={false} />);
    expect(trigger).toHaveFocus();
    trigger.remove();
  });
});

describe('usePresence', () => {
  it('stays mounted while closing, then closes after the exit time', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ open }) => usePresence(open, 250), {
      initialProps: { open: true },
    });
    expect(result.current).toBe('open');
    rerender({ open: false });
    expect(result.current).toBe('closing');
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(result.current).toBe('closed');
  });

  it('closes at once with no exit time', () => {
    const { result, rerender } = renderHook(({ open }) => usePresence(open, 0), {
      initialProps: { open: false },
    });
    expect(result.current).toBe('closed');
    rerender({ open: true });
    expect(result.current).toBe('open');
    rerender({ open: false });
    expect(result.current).toBe('closed');
  });
});
