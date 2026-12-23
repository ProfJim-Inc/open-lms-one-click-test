import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

/** True while the element's content is wider or taller than its box; `content` re-measures. */
export function useOverflowing(ref: RefObject<HTMLElement | null>, content?: unknown): boolean {
  const [overflowing, setOverflowing] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const measure = () =>
      setOverflowing(el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [ref, content]);
  return overflowing;
}
