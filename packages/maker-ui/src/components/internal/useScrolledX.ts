import { useEffect } from 'react';
import type { RefObject } from 'react';

/** Marks the box `data-scrolled-x` while it is scrolled sideways; styles key off it, no re-render. */
export function useScrolledX(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const box = ref.current;
    if (!box) {
      return undefined;
    }
    const mark = (): void => {
      box.toggleAttribute('data-scrolled-x', box.scrollLeft > 0);
    };
    mark();
    box.addEventListener('scroll', mark, { passive: true });
    return () => box.removeEventListener('scroll', mark);
  }, [ref]);
}
