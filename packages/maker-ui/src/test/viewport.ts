import { vi } from 'vitest';

/** Whether every min and max in one media query holds for this window. */
function holds(query: string, size: { width: number; height: number }): boolean {
  const limits = [...query.matchAll(/(min|max)-(width|height):\s*([\d.]+)px/g)];
  return (
    limits.length > 0 &&
    limits.every(([, bound, axis, px]) => {
      const actual = size[axis as 'width' | 'height'];
      return bound === 'min' ? actual >= Number(px) : actual <= Number(px);
    })
  );
}

/** Stubs `window.matchMedia` so size queries answer for a window `width` by `height` px. */
export function stubViewport(width: number, height = 900): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.split(',').some((one) => holds(one, { width, height })),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  );
}
