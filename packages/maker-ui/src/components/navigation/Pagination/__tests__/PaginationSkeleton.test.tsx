import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { PaginationSkeleton } from '../PaginationSkeleton';

const blocks = () => Array.from(document.querySelectorAll('[data-maker-skeleton]'));

describe('PaginationSkeleton', () => {
  it('holds the pager row: range text, rows per page, page position and two steps', () => {
    renderMaker(<PaginationSkeleton />);
    expect(blocks()).toHaveLength(5);
  });

  it('leaves out rows per page when the real pager has none', () => {
    renderMaker(<PaginationSkeleton withPageSize={false} />);
    expect(blocks()).toHaveLength(4);
  });

  it('is decorative: hidden from assistive tech, with no controls', () => {
    const { container } = renderMaker(<PaginationSkeleton />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
