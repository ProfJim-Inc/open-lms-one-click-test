import { useEffect, useRef, useState } from 'react';

export interface CountUpOptions {
  value: number;
  from: number;
  duration: number;
  reduced: boolean;
}

/** easeOutCubic: fast start, gentle landing. */
export function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

/** Decimal places of `n`, so intermediate frames keep the final value's precision. */
export function decimalsOf(n: number): number {
  const [, fraction = ''] = String(n).split('.');
  return Math.min(fraction.length, 6);
}

function frameValue(from: number, to: number, progress: number, decimals: number): number {
  const raw = from + (to - from) * easeOutCubic(progress);
  const scale = 10 ** decimals;
  return Math.round(raw * scale) / scale;
}

/** Number that animates from `from` (then from the shown value) to `value`. */
export function useCountUp({ value, from, duration, reduced }: CountUpOptions): number {
  const [current, setCurrent] = useState(reduced ? value : from);
  const shownRef = useRef(reduced ? value : from);
  useEffect(() => {
    if (reduced || duration <= 0) {
      shownRef.current = value;
      setCurrent(value);
      return undefined;
    }
    const start = shownRef.current;
    const decimals = decimalsOf(value);
    const t0 = performance.now();
    let frame = 0;
    const step = (now: number): void => {
      const progress = Math.min(1, (now - t0) / duration);
      shownRef.current = progress === 1 ? value : frameValue(start, value, progress, decimals);
      setCurrent(shownRef.current);
      if (progress < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduced]);
  return current;
}
