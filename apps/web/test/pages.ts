/** As many as a picker asks the API for at a time. */
export const PAGE = 20;

export interface TestPage<T> {
  items: T[];
  next: string | null;
}

/** Stands in for a list in the API: one page of `all`, from a cursor it gave before. */
export function pageOf<T>(all: readonly T[], after: unknown): TestPage<T> {
  const start = after === null ? 0 : Number(String(after).replace('from-', ''));
  const end = start + PAGE;
  return { items: all.slice(start, end), next: end < all.length ? `from-${end}` : null };
}

/** Names that all hold `name` and all sort before it, so it is on a later page. */
export const namesBefore = (name: string, count: number): string[] =>
  Array.from({ length: count }, (_, n) => `Area ${String(n + 1).padStart(3, '0')} ${name}`);
