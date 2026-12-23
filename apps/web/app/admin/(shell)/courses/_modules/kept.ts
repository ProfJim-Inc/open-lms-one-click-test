import type { z } from 'zod';

/** Storage can be turned off. The page then works as before, and keeps nothing. */
function attempt<T>(use: (storage: Storage) => T): T | null {
  try {
    return use(window.sessionStorage);
  } catch {
    return null;
  }
}

export function forgetKept(key: string): void {
  attempt((storage) => storage.removeItem(key));
}

export function keep(key: string, value: { owner: string }): void {
  attempt((storage) => storage.setItem(key, JSON.stringify(value)));
}

/**
 * What this person kept in this tab, or null. Anything else is cleared rather than shown: what is
 * not of this shape, and what someone else left in the tab before signing out.
 */
export function readKept<T extends { owner: string }>(
  key: string,
  shape: z.ZodType<T>,
  owner: string,
): T | null {
  const raw = attempt((storage) => storage.getItem(key));
  if (raw === null) {
    return null;
  }
  const kept = shape.safeParse(attempt(() => JSON.parse(raw) as unknown));
  if (!kept.success || kept.data.owner !== owner) {
    forgetKept(key);
    return null;
  }
  return kept.data;
}
