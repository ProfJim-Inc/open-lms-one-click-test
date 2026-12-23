import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import type { JSX } from 'react';
import { describe, expect, it } from 'vitest';
import { useScrolledX } from '../useScrolledX';

function Box(): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useScrolledX(ref);
  return <div ref={ref} data-testid="box" />;
}

const scrollTo = (box: HTMLElement, left: number): void => {
  box.scrollLeft = left;
  fireEvent.scroll(box);
};

// A pinned column shows its edge only once the columns beside it have scrolled under it.
describe('useScrolledX', () => {
  it('leaves an unscrolled box unmarked', () => {
    render(<Box />);
    expect(screen.getByTestId('box').hasAttribute('data-scrolled-x')).toBe(false);
  });

  it('marks the box once it scrolls sideways', () => {
    render(<Box />);
    const box = screen.getByTestId('box');
    scrollTo(box, 40);
    expect(box.hasAttribute('data-scrolled-x')).toBe(true);
  });

  it('clears the mark when it scrolls back to the start', () => {
    render(<Box />);
    const box = screen.getByTestId('box');
    scrollTo(box, 40);
    scrollTo(box, 0);
    expect(box.hasAttribute('data-scrolled-x')).toBe(false);
  });
});
