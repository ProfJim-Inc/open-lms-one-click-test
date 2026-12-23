import type { JSX } from 'react';
import { GridRoot } from './PageGrid.styles';
import type { PageGridElement, PageGridProps } from './PageGrid.types';

/** Responsive page grid: the page column, a stat-card row, or a wide/narrow split. */
export function PageGrid<E extends PageGridElement = 'div'>(props: PageGridProps<E>): JSX.Element {
  const { kind = 'stack', as, ...root } = props as PageGridProps<PageGridElement>;
  return <GridRoot {...(root as PageGridProps)} as={as ?? 'div'} data-kind={kind} />;
}
