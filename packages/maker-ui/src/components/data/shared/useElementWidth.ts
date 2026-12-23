import { useEffect, useState } from 'react';

export interface ElementWidth {
  /** Callback ref for the measured element; survives remounts. */
  ref: (el: HTMLElement | null) => void;
  /** Content width in px; 0 until measured. */
  width: number;
}

/** The element's content width, kept current with a ResizeObserver. */
export function useElementWidth(): ElementWidth {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver((entries) => {
      setWidth(Math.floor(entries[0]?.contentRect.width ?? el.clientWidth));
    });
    observer.observe(el);
    setWidth(Math.floor(el.clientWidth));
    return () => observer.disconnect();
  }, [el]);
  return { ref: setEl, width };
}
