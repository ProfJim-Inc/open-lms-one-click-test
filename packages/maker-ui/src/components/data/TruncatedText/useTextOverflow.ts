import { useCallback, useEffect, useState } from 'react';
import type { RefCallback } from 'react';

export interface TextOverflow<T extends HTMLElement> {
  /** Put on the element that truncates (it needs `overflow: hidden` and a width). */
  ref: RefCallback<T>;
  /** True while the text is cut off, so a full-name tooltip is worth showing. */
  overflowing: boolean;
}

const isCut = (element: HTMLElement): boolean => element.scrollWidth > element.clientWidth;

/** Measures whether an ellipsised element is cut off, again whenever it resizes or `text` changes. */
export function useTextOverflow<T extends HTMLElement = HTMLSpanElement>(
  text: string,
): TextOverflow<T> {
  const [element, setElement] = useState<T | null>(null);
  const [overflowing, setOverflowing] = useState(false);
  const ref = useCallback((node: T | null) => setElement(node), []);
  useEffect(() => {
    if (!element) {
      return undefined;
    }
    const measure = () => setOverflowing(isCut(element));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, text]);
  return { ref, overflowing };
}
