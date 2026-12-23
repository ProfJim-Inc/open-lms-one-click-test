import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { CompactPager } from '../CompactPager';
import { compactPagerExamples } from '../CompactPager.examples';

const noop = (): void => undefined;
const button = (name: string) => screen.getByRole('button', { name });

function Controlled({ start, spy }: { start: number; spy: (page: number) => void }): JSX.Element {
  const [page, setPage] = useState(start);
  const change = (next: number): void => {
    setPage(next);
    spy(next);
  };
  return <CompactPager page={page} pages={12} onPageChange={change} />;
}

describe('CompactPager', () => {
  it('shows the position visibly and in words', () => {
    renderMaker(<CompactPager page={3} pages={12} onPageChange={noop} />);
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(nav).toHaveTextContent('3 / 12');
    expect(nav).toHaveTextContent('Page 3 of 12');
  });

  it.each([
    [1, 12, [true, true, false, false]],
    [6, 12, [false, false, false, false]],
    [12, 12, [false, false, true, true]],
    [1, 1, [true, true, true, true]],
  ])('page %i of %i disables the right edges', (page, pages, disabled) => {
    renderMaker(<CompactPager page={page} pages={pages} onPageChange={noop} />);
    const names = ['First page', 'Previous page', 'Next page', 'Last page'];
    expect(names.map((name) => (button(name) as HTMLButtonElement).disabled)).toEqual(disabled);
  });

  it.each([
    ['First page', 1],
    ['Previous page', 5],
    ['Next page', 7],
    ['Last page', 12],
  ])('%s asks for page %i', async (name, page) => {
    const onPageChange = vi.fn();
    renderMaker(<CompactPager page={6} pages={12} onPageChange={onPageChange} />);
    await userEvent.click(button(name));
    expect(onPageChange).toHaveBeenCalledWith(page);
  });

  it('works from the keyboard and keeps focus at the edge', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderMaker(<Controlled start={2} spy={spy} />);
    button('Last page').focus();
    await user.keyboard('{Enter}');
    expect(spy).toHaveBeenCalledWith(12);
    expect(button('Last page')).toBeDisabled();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBeEnabled();
  });

  it('with text ends shows Newest and Oldest at the two ends around the stepper', async () => {
    const onPageChange = vi.fn();
    renderMaker(
      <CompactPager
        page={1}
        pages={2}
        onPageChange={onPageChange}
        ends="text"
        labels={{ first: 'Newest', last: 'Oldest' }}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    const names = Array.from(nav.querySelectorAll('button')).map(
      (b) => b.getAttribute('aria-label') ?? b.textContent,
    );
    expect(names).toEqual(['Newest', 'Previous page', 'Next page', 'Oldest']);
    expect(button('Newest')).toBeDisabled();
    await userEvent.click(button('Oldest'));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('clamps an out-of-range page for display', () => {
    renderMaker(<CompactPager page={40} pages={12} onPageChange={noop} />);
    expect(screen.getByRole('navigation')).toHaveTextContent('12 / 12');
  });

  it('renders a jump slot with the current position', async () => {
    const onPageChange = vi.fn();
    renderMaker(
      <CompactPager
        page={4}
        pages={9}
        onPageChange={onPageChange}
        labels={{ nav: 'Versions' }}
        jumpSlot={({ page, pages, onPageChange: jump }) => (
          <button type="button" onClick={() => jump(pages)}>
            Jump from {page}
          </button>
        )}
      />,
    );
    await userEvent.click(button('Jump from 4'));
    expect(onPageChange).toHaveBeenCalledWith(9);
    expect(screen.getByRole('navigation', { name: 'Versions' })).toBeInTheDocument();
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(compactPagerExamples)).toEqual([]);
  });
});
