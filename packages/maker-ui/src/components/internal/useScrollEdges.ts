import { useCallback, useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { useReducedMotion } from '../../hooks';
import { observeSizes } from './observeSizes';

export type ScrollAxis = 'horizontal' | 'vertical';

export interface ScrollEdges {
  /** Content is hidden before the visible part. */
  canScrollStart: boolean;
  /** Content is hidden after the visible part. */
  canScrollEnd: boolean;
  /** Scrolls `delta` px along the axis (negative goes back); a jump under reduced motion. */
  scrollByStep: (delta: number) => void;
}

interface AxisKeys {
  position: 'scrollLeft' | 'scrollTop';
  box: 'clientWidth' | 'clientHeight';
  content: 'scrollWidth' | 'scrollHeight';
  side: 'left' | 'top';
}

const AXES: Record<ScrollAxis, AxisKeys> = {
  horizontal: { position: 'scrollLeft', box: 'clientWidth', content: 'scrollWidth', side: 'left' },
  vertical: { position: 'scrollTop', box: 'clientHeight', content: 'scrollHeight', side: 'top' },
};

interface Edges {
  start: boolean;
  end: boolean;
}

const NONE: Edges = { start: false, end: false };

// The 1px slack absorbs fractional scroll positions on zoomed and high-density screens.
function readEdges(el: HTMLElement, { position, box, content }: AxisKeys): Edges {
  return { start: el[position] > 0, end: el[position] + el[box] < el[content] - 1 };
}

/** Calls `onChange` when the box scrolls, or it or one of its items changes size. */
function watch(el: HTMLElement, onChange: () => void): () => void {
  el.addEventListener('scroll', onChange, { passive: true });
  const unobserve = observeSizes(el, onChange);
  return () => {
    el.removeEventListener('scroll', onChange);
    unobserve();
  };
}

/** Which ends of a scrolling box hide content, and a step to scroll it; `itemCount` re-attaches. */
export function useScrollEdges(
  ref: RefObject<HTMLElement | null>,
  axis: ScrollAxis,
  itemCount: number,
): ScrollEdges {
  const [edges, setEdges] = useState(NONE);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return undefined;
    }
    const measure = (): void => {
      const next = readEdges(el, AXES[axis]);
      setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
    };
    measure();
    return watch(el, measure);
  }, [ref, axis, itemCount]);
  const scrollByStep = useCallback(
    (delta: number) => {
      ref.current?.scrollBy({ [AXES[axis].side]: delta, behavior: reduced ? 'auto' : 'smooth' });
    },
    [ref, axis, reduced],
  );
  return { canScrollStart: edges.start, canScrollEnd: edges.end, scrollByStep };
}
