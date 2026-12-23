import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

/** Measures the element while idle and returns that width while `locked`. */
export function useLockedWidth(
  ref: RefObject<HTMLElement | null>,
  locked: boolean,
): number | undefined {
  const idleWidth = useRef<number | undefined>(undefined);
  const lockedNow = useRef(locked);
  const [width, setWidth] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    lockedNow.current = locked;
    if (!locked) {
      idleWidth.current = ref.current?.getBoundingClientRect().width;
    } else if (width !== idleWidth.current) {
      setWidth(idleWidth.current);
    }
  });
  // A web font that arrives after the last idle render widens the button without a render.
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(() => {
      if (!lockedNow.current) {
        idleWidth.current = element.getBoundingClientRect().width;
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return locked ? width : undefined;
}
