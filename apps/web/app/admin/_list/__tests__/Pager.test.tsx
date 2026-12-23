import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../test/render';
import { Pager, type PagerProps } from '../Pager';

afterEach(cleanup);

const pager = (over: Partial<PagerProps> = {}): PagerProps => ({
  label: 'Pages of people',
  countText: '25 people on this page',
  onFirstPage: false,
  previous: { known: true, after: null },
  next: 'next-page',
  pending: false,
  paging: null,
  onPage: vi.fn(),
  ...over,
});
const heights = (): string[] =>
  screen.getAllByRole('button').map((button) => getComputedStyle(button).height);

describe('the pager of a list', () => {
  it('draws Previous and Next at the usual size', () => {
    renderInTheme(<Pager {...pager()} />);

    expect(heights()).toEqual(['40px', '40px']);
  });

  it('draws them at touch size where the list asks for it', () => {
    renderInTheme(<Pager {...pager({ touch: true })} />);

    expect(heights()).toEqual(['48px', '48px']);
  });

  it('goes to the page a button names', () => {
    const onPage = vi.fn();
    renderInTheme(<Pager {...pager({ touch: true, onPage })} />);

    screen.getByRole('button', { name: 'Next' }).click();

    expect(onPage).toHaveBeenCalledWith('next', 'next-page');
  });
});
