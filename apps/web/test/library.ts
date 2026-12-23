import type { LibraryItem } from '../app/_api/library';

export const LIBRARY_ITEM_ID = '33333333-3333-4333-8333-333333333301';
const CREATED = '2026-12-02T10:00:00.000Z';

/** A web page in the library, changed by what a test passes. */
export const aLibraryItem = (changes: Partial<LibraryItem> = {}): LibraryItem => ({
  id: LIBRARY_ITEM_ID,
  title: 'Our pricing page',
  description: null,
  content: { kind: 'link', url: 'https://learn.example.org/price', completionRule: 'on_confirm' },
  thumbnailUrl: null,
  usedInCourses: 0,
  archivedAt: null,
  createdAt: CREATED,
  updatedAt: CREATED,
  ...changes,
});
