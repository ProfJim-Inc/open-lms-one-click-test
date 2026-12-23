import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Pagination } from '../Pagination';
import { paginationExamples } from '../Pagination.examples';
import type { PaginationProps } from '../Pagination.types';

const noop = (): void => undefined;

function Controlled(props: Partial<PaginationProps>): JSX.Element {
  const [page, setPage] = useState(props.page ?? 1);
  return (
    <Pagination
      pageSize={10}
      total={46}
      {...props}
      page={page}
      onPageChange={(next) => {
        setPage(next);
        props.onPageChange?.(next);
      }}
    />
  );
}

const prev = () => screen.getByRole('button', { name: 'Previous page' });
const next = () => screen.getByRole('button', { name: 'Next page' });

describe('Pagination', () => {
  it('is a named nav with range and page text', () => {
    renderMaker(<Pagination page={1} pageSize={10} total={46} onPageChange={noop} />);
    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    expect(nav).toHaveTextContent('Showing 1–10 of 46');
    expect(nav).toHaveTextContent('Page 1 of 5');
  });

  it('disables Previous on the first page and Next on the last', () => {
    const { rerender } = renderMaker(
      <Pagination page={1} pageSize={10} total={46} onPageChange={noop} />,
    );
    expect(prev()).toBeDisabled();
    expect(next()).toBeEnabled();
    rerender(<Pagination page={5} pageSize={10} total={46} onPageChange={noop} />);
    expect(prev()).toBeEnabled();
    expect(next()).toBeDisabled();
    expect(screen.getByRole('navigation')).toHaveTextContent('Showing 41–46 of 46');
  });

  it('steps pages by keyboard and keeps focus when an edge disables its button', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    renderMaker(<Controlled page={4} onPageChange={onPageChange} />);
    next().focus();
    await user.keyboard('{Enter}');
    expect(onPageChange).toHaveBeenLastCalledWith(5);
    expect(next()).toBeDisabled();
    expect(prev()).toHaveFocus();
    await user.keyboard(' ');
    expect(onPageChange).toHaveBeenLastCalledWith(4);
  });

  it('shows a dash and no page count when the total is unknown', () => {
    const { rerender } = renderMaker(
      <Pagination page={2} pageSize={10} total={null} onPageChange={noop} />,
    );
    expect(screen.getByRole('navigation')).toHaveTextContent('—');
    expect(screen.getByRole('navigation')).toHaveTextContent(/Page 2$/);
    expect(next()).toBeEnabled();
    rerender(
      <Pagination page={2} pageSize={10} total={null} hasNextPage={false} onPageChange={noop} />,
    );
    expect(next()).toBeDisabled();
  });

  it('hides the range and disables both steps with no rows', () => {
    const { container } = renderMaker(
      <Pagination page={1} pageSize={10} total={0} onPageChange={noop} />,
    );
    expect(container.querySelector('[data-pager-range]')).toBeEmptyDOMElement();
    expect(prev()).toBeDisabled();
    expect(next()).toBeDisabled();
  });

  it('offers 10, 25 and 50 rows in a Maker select and keeps the first visible row on change', async () => {
    const onPageSizeChange = vi.fn();
    const onPageChange = vi.fn();
    renderMaker(
      <Pagination
        page={3}
        pageSize={10}
        total={46}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />,
    );
    const size = screen.getByRole('combobox', { name: 'Rows per page' });
    expect(size).toHaveTextContent('10');
    await userEvent.click(size);
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['10', '25', '50']);
    await userEvent.click(screen.getByRole('option', { name: '25' }));
    expect(onPageSizeChange).toHaveBeenCalledWith(25);
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('hands the rows-per-page control to a slot', async () => {
    const onPageSizeChange = vi.fn();
    renderMaker(
      <Pagination
        page={1}
        pageSize={25}
        total={46}
        onPageChange={noop}
        onPageSizeChange={onPageSizeChange}
        pageSizeOptions={[25, 100]}
        pageSizeSlot={({ value, options, onChange, label }) => (
          <button type="button" aria-label={label} onClick={() => onChange(options[1] ?? value)}>
            {value}
          </button>
        )}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Rows per page' }));
    expect(onPageSizeChange).toHaveBeenCalledWith(100);
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('hides rows per page without onPageSizeChange and takes translated labels', () => {
    renderMaker(
      <Pagination
        page={1}
        pageSize={10}
        total={46}
        onPageChange={noop}
        labels={{ nav: 'Paginación', next: 'Siguiente', page: ({ page }) => `Página ${page}` }}
      />,
    );
    expect(screen.getByRole('navigation', { name: 'Paginación' })).toHaveTextContent('Página 1');
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled();
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('forwards DOM attributes but not its own props', () => {
    renderMaker(
      <Pagination page={1} pageSize={10} total={46} onPageChange={noop} data-testid="pager" />,
    );
    const nav = screen.getByTestId('pager');
    expect(nav).not.toHaveAttribute('page');
    expect(nav).not.toHaveAttribute('total');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(paginationExamples)).toEqual([]);
  });
});
