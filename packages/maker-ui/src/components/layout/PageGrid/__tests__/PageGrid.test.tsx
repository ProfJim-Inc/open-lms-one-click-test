import { screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { PageGrid } from '../PageGrid';
import { pageGridExamples } from '../PageGrid.examples';

describe('PageGrid', () => {
  it('defaults to the one-column page stack', () => {
    renderMaker(
      <PageGrid data-testid="grid">
        <div />
      </PageGrid>,
    );
    const grid = screen.getByTestId('grid');
    expect(grid).toHaveAttribute('data-kind', 'stack');
    expect(grid).toHaveStyle({ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' });
  });

  it.each([
    ['stats', 'repeat(4, minmax(0, 1fr))'],
    ['split', 'minmax(0, 1.55fr) minmax(0, 1fr)'],
  ] as const)('%s lays out %s', (kind, columns) => {
    renderMaker(
      <PageGrid kind={kind} data-testid="grid">
        <div />
      </PageGrid>,
    );
    expect(screen.getByTestId('grid')).toHaveStyle({ gridTemplateColumns: columns });
  });

  it('renders a list of stat cards when asked', () => {
    renderMaker(
      <PageGrid kind="stats" as="ul" aria-label="This month">
        <li>Learners</li>
      </PageGrid>,
    );
    expect(screen.getByRole('list', { name: 'This month' })).toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveTextContent('Learners');
  });

  it('types and forwards the ref for the element chosen with `as`', () => {
    const list = createRef<HTMLUListElement>();
    renderMaker(
      <PageGrid kind="stats" as="ul" ref={list} aria-label="Stats">
        <li>Learners</li>
      </PageGrid>,
    );
    expect(list.current?.tagName).toBe('UL');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(pageGridExamples)).toEqual([]);
  });
});
