import { z } from 'zod';

// The API only hands out a cursor for the next page. So "Previous" is remembered here: each page
// shown notes which page its next cursor came from. Kept per tab, for one search at a time.

const MAX_PAGES = 200;
// Stands for "the first page", which has no cursor.
const FIRST_PAGE = '';

const Trail = z.object({ filters: z.string(), before: z.record(z.string(), z.string()) });
type Trail = z.infer<typeof Trail>;

export interface ShownPage {
  /** The list's address without the page position. */
  filters: string;
  after: string | null;
  next: string | null;
}

export type PreviousPage = { known: true; after: string | null } | { known: false };

function parse(stored: string | null, filters: string): Trail {
  try {
    const trail = Trail.safeParse(JSON.parse(stored ?? 'null'));
    return trail.success && trail.data.filters === filters ? trail.data : { filters, before: {} };
  } catch {
    return { filters, before: {} };
  }
}

/** What to store after a page was shown; the stored value unchanged when there is nothing new. */
export function rememberPage(stored: string | null, page: ShownPage): string | null {
  if (page.next === null) {
    return stored;
  }
  const { before } = parse(stored, page.filters);
  const known = Object.entries(before).filter(([cursor]) => cursor !== page.next);
  const kept = [...known, [page.next, page.after ?? FIRST_PAGE] as const].slice(-MAX_PAGES);
  return JSON.stringify({ filters: page.filters, before: Object.fromEntries(kept) });
}

/** The page before the one at `after`, when this tab has been there. */
export function previousPage(stored: string | null, filters: string, after: string): PreviousPage {
  const { before } = parse(stored, filters);
  if (!Object.hasOwn(before, after)) {
    return { known: false };
  }
  const previous = before[after];
  return {
    known: true,
    after: previous === FIRST_PAGE || previous === undefined ? null : previous,
  };
}
