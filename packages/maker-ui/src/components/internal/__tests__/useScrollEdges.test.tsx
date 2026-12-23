import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useScrollEdges } from '../useScrollEdges';
import type { ScrollAxis } from '../useScrollEdges';

interface BoxProps {
  axis?: ScrollAxis;
  items?: number;
}

function Box({ axis = 'horizontal', items = 3 }: BoxProps): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const { canScrollStart, canScrollEnd, scrollByStep } = useScrollEdges(ref, axis, items);
  return (
    <>
      <div ref={ref} data-testid="box" data-start={canScrollStart} data-end={canScrollEnd}>
        {Array.from({ length: items }, (_, index) => (
          <span key={index} data-testid="item" />
        ))}
      </div>
      <button type="button" onClick={() => scrollByStep(240)}>
        forward
      </button>
    </>
  );
}

/** jsdom has no layout: every element reports this content size and box size. */
function stubSizes(content: number, box: number): void {
  for (const side of ['Width', 'Height'] as const) {
    vi.spyOn(HTMLElement.prototype, `scroll${side}`, 'get').mockReturnValue(content);
    vi.spyOn(HTMLElement.prototype, `client${side}`, 'get').mockReturnValue(box);
  }
}

interface FakeObserver {
  resize: () => void;
  observed: Element[];
}

function stubObserver(): FakeObserver {
  const fake: FakeObserver = { resize: () => {}, observed: [] };
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        fake.resize = callback;
        fake.observed = [];
      }
      observe(target: Element): void {
        fake.observed.push(target);
      }
      disconnect(): void {}
    },
  );
  return fake;
}

function stubReducedMotion(matches: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

const box = (): HTMLElement => screen.getByTestId('box');
const edges = (): [string | null, string | null] => [
  box().getAttribute('data-start'),
  box().getAttribute('data-end'),
];

function scrollTo(position: number, side: 'scrollLeft' | 'scrollTop' = 'scrollLeft'): void {
  box()[side] = position;
  fireEvent.scroll(box());
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useScrollEdges', () => {
  it('reports nothing to scroll to when the content fits', () => {
    stubSizes(200, 200);
    render(<Box />);
    expect(edges()).toEqual(['false', 'false']);
  });

  it('at the start, can only scroll to the end', () => {
    stubSizes(600, 200);
    render(<Box />);
    expect(edges()).toEqual(['false', 'true']);
  });

  it('in the middle, can scroll both ways', () => {
    stubSizes(600, 200);
    render(<Box />);
    scrollTo(150);
    expect(edges()).toEqual(['true', 'true']);
  });

  it('at the end, can only scroll back, and a sub-pixel remainder still counts as the end', () => {
    stubSizes(600, 200);
    render(<Box />);
    scrollTo(399.5);
    expect(edges()).toEqual(['true', 'false']);
  });

  it('measures again when the box shrinks without any scroll', () => {
    const observer = stubObserver();
    stubSizes(200, 200);
    render(<Box />);
    expect(edges()).toEqual(['false', 'false']);
    stubSizes(200, 120);
    act(() => observer.resize());
    expect(edges()).toEqual(['false', 'true']);
  });

  it('watches the box and each item, and the new set when the item count changes', () => {
    const observer = stubObserver();
    stubSizes(200, 200);
    const { rerender } = render(<Box items={2} />);
    expect(observer.observed).toEqual([box(), ...screen.getAllByTestId('item')]);
    stubSizes(600, 200);
    rerender(<Box items={5} />);
    expect(observer.observed).toEqual([box(), ...screen.getAllByTestId('item')]);
    expect(observer.observed).toHaveLength(6);
    expect(edges()).toEqual(['false', 'true']);
  });

  it('reads the vertical axis from the scroll height and top', () => {
    stubSizes(600, 200);
    render(<Box axis="vertical" />);
    scrollTo(400, 'scrollTop');
    expect(edges()).toEqual(['true', 'false']);
  });

  it('scrolls by a step along its axis, smoothly', () => {
    stubSizes(600, 200);
    const { unmount } = render(<Box />);
    const sideways = (box().scrollBy = vi.fn());
    fireEvent.click(screen.getByRole('button', { name: 'forward' }));
    expect(sideways).toHaveBeenCalledWith({ left: 240, behavior: 'smooth' });
    unmount();
    render(<Box axis="vertical" />);
    const down = (box().scrollBy = vi.fn());
    fireEvent.click(screen.getByRole('button', { name: 'forward' }));
    expect(down).toHaveBeenCalledWith({ top: 240, behavior: 'smooth' });
  });

  it('jumps instead of gliding under reduced motion', () => {
    stubReducedMotion(true);
    stubSizes(600, 200);
    render(<Box />);
    const scrollBy = (box().scrollBy = vi.fn());
    fireEvent.click(screen.getByRole('button', { name: 'forward' }));
    expect(scrollBy).toHaveBeenCalledWith({ left: 240, behavior: 'auto' });
  });
});
