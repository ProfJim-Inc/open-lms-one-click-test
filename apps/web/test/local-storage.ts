import { vi } from 'vitest';

/** An empty `localStorage`. Node's own stands in the way of jsdom's and is undefined in tests. */
export function freshLocalStorage(): void {
  const items = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  });
}
