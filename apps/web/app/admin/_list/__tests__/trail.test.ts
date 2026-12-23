// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { previousPage, rememberPage } from '../trail';

const SEARCH = '/admin/people?q=rao';
const OTHER = '/admin/people?q=ra';

// Walks first page -> A -> B, as following "Next" twice would.
const walked = (): string | null =>
  rememberPage(rememberPage(null, { filters: SEARCH, after: null, next: 'A' }), {
    filters: SEARCH,
    after: 'A',
    next: 'B',
  });

describe('the pages this tab has been through', () => {
  it('knows the page before the second page is the first page', () => {
    expect(previousPage(walked(), SEARCH, 'A')).toEqual({ known: true, after: null });
  });

  it('knows the page before the third page', () => {
    expect(previousPage(walked(), SEARCH, 'B')).toEqual({ known: true, after: 'A' });
  });

  it('does not know the page before one it never led to', () => {
    expect(previousPage(walked(), SEARCH, 'Z')).toEqual({ known: false });
  });

  it('knows nothing before anything was remembered', () => {
    expect(previousPage(null, SEARCH, 'A')).toEqual({ known: false });
  });

  it('forgets the pages of another search', () => {
    expect(previousPage(walked(), OTHER, 'A')).toEqual({ known: false });
  });

  it('starts again when the search changes', () => {
    const changed = rememberPage(walked(), { filters: OTHER, after: null, next: 'C' });
    expect(previousPage(changed, SEARCH, 'A')).toEqual({ known: false });
    expect(previousPage(changed, OTHER, 'C')).toEqual({ known: true, after: null });
  });

  it('remembers nothing for a last page', () => {
    expect(rememberPage(null, { filters: SEARCH, after: 'A', next: null })).toBeNull();
  });

  it('keeps what it knew when a last page is shown', () => {
    const kept = rememberPage(walked(), { filters: SEARCH, after: 'B', next: null });
    expect(previousPage(kept, SEARCH, 'B')).toEqual({ known: true, after: 'A' });
  });

  it('survives a stored value that is not its own', () => {
    expect(previousPage('{"nonsense":true', SEARCH, 'A')).toEqual({ known: false });
    expect(previousPage('{"filters":"x","before":"no"}', SEARCH, 'A')).toEqual({ known: false });
  });

  it('keeps only the most recent pages', () => {
    let stored: string | null = null;
    for (let page = 0; page < 300; page += 1) {
      stored = rememberPage(stored, {
        filters: SEARCH,
        after: page === 0 ? null : `c${page}`,
        next: `c${page + 1}`,
      });
    }
    expect(previousPage(stored, SEARCH, 'c300')).toEqual({ known: true, after: 'c299' });
    expect(previousPage(stored, SEARCH, 'c1')).toEqual({ known: false });
  });
});
