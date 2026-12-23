import { vi } from 'vitest';

/** Stubs `window.matchMedia` so every query reports `matches`. */
export function stubReducedMotion(matches: boolean): void {
  const list = {
    matches,
    media: '(prefers-reduced-motion: reduce)',
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  } as unknown as MediaQueryList;
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => list),
  );
}
