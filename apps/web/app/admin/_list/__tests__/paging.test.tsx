import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSX } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Navigate, Paged } from '../navigation';
import { usePaging } from '../paging';

const go = vi.fn<Navigate<Paged>>();
const scrolled = vi.fn();
const focused = vi.spyOn(HTMLElement.prototype, 'focus');

/** A list as every admin list builds one: its rows in a region, then the ways to change it. */
function List({ rows }: { rows: string }): JSX.Element {
  const { results, page, change } = usePaging(rows, go, false);
  return (
    <>
      <div ref={results} tabIndex={-1} role="region" aria-label="Rows">
        {rows}
      </div>
      <button onClick={() => page('next', 'A')}>Next</button>
      <button onClick={() => change((asked) => asked, 'replace')}>Search</button>
    </>
  );
}

const region = () => screen.getByRole('region', { name: 'Rows' });
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  Element.prototype.scrollIntoView = scrolled;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('after Previous or Next', () => {
  it('brings the top of the new rows into view', async () => {
    const { rerender } = render(<List rows="page one" />);
    await click('Next');
    expect(scrolled).not.toHaveBeenCalled();

    rerender(<List rows="page two" />);

    expect(scrolled.mock.contexts).toEqual([region()]);
  });

  it('jumps there in one move, as a new page does: a glide can stop part-way and moves the page for seconds', async () => {
    const { rerender } = render(<List rows="page one" />);
    await click('Next');

    rerender(<List rows="page two" />);

    expect(scrolled).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
  });

  it('still starts keyboard and screen-reader users at the rows, and leaves the scrolling to the one move', async () => {
    const { rerender } = render(<List rows="page one" />);
    await click('Next');
    focused.mockClear();

    rerender(<List rows="page two" />);

    expect(document.activeElement).toBe(region());
    expect(focused).toHaveBeenCalledWith({ preventScroll: true });
  });
});

describe('after a search or filter', () => {
  it('leaves the view and the focus where they are', async () => {
    const { rerender } = render(<List rows="everyone" />);
    await click('Search');

    rerender(<List rows="matches" />);

    expect(scrolled).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Search' }));
  });

  it('does not scroll when a search follows a page change that was never shown', async () => {
    const { rerender } = render(<List rows="page one" />);
    await click('Next');
    await click('Search');

    rerender(<List rows="matches" />);

    expect(scrolled).not.toHaveBeenCalled();
  });
});
