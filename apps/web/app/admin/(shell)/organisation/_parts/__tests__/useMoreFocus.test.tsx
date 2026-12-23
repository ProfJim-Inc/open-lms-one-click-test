import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState, type JSX } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useMoreFocus } from '../useMoreFocus';

interface ListProps {
  /** How many rows each page brings, in turn. */
  pages: number[];
  linked: boolean;
}

/** A list that grows by a page each time it is asked, and loses its button with the last one. */
function List({ pages, linked }: ListProps): JSX.Element {
  const list = useRef<HTMLUListElement>(null);
  const [shown, setShown] = useState(1);
  const items = Array.from(
    { length: pages.slice(0, shown).reduce((a, b) => a + b, 0) },
    (_, n) => n,
  );
  const more = useMoreFocus(list, { items, more: () => setShown((now) => now + 1) });
  return (
    <>
      <ul ref={list}>
        {items.map((n) => (
          <li key={n} tabIndex={-1} aria-label={`Row ${n + 1}`}>
            {linked ? <a href={`/people/${n + 1}`}>{`Person ${n + 1}`}</a> : `Person ${n + 1}`}
          </li>
        ))}
      </ul>
      {shown < pages.length ? <button onClick={more}>Show more</button> : null}
      <button>Elsewhere</button>
    </>
  );
}

const showMore = () => userEvent.click(screen.getByRole('button', { name: 'Show more' }));
afterEach(cleanup);

describe('the keyboard after "show more"', () => {
  it('goes to the first new row when the last page takes the button away', async () => {
    render(<List pages={[2, 2]} linked />);
    await showMore();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Person 3' })),
    );
  });

  it('goes to the row itself when nothing in it takes the focus', async () => {
    render(<List pages={[2, 2]} linked={false} />);
    await showMore();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Row 3')));
  });

  it('stays on the button while there is more to show', async () => {
    render(<List pages={[2, 2, 2]} linked />);
    await showMore();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show more' }));
  });

  it('leaves the focus alone when the list grows for another reason', async () => {
    const { rerender } = render(<List pages={[2]} linked />);
    screen.getByRole('button', { name: 'Elsewhere' }).focus();
    rerender(<List pages={[3]} linked />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Elsewhere' }));
  });
});
