'use client';

import type { JSX } from 'react';
import { Pager } from '../../../_list/Pager';
import type { Step } from '../../../_list/paging';
import type { ListState } from './list-state';
import { usePreviousPage } from './navigation';

export type { Step } from '../../../_list/paging';

export interface ListPagerProps {
  state: ListState;
  /** How many people this page shows. The API gives no total, so none is claimed. */
  count: number;
  next: string | null;
  /** A change of any kind is on its way; the page ignores paging until it is shown. */
  pending: boolean;
  /** The page change on its way, if the change on its way is one. */
  paging: Step | null;
  onPage: (step: Step, after: string | null) => void;
}

const countText = (count: number): string =>
  count === 1 ? '1 person on this page' : `${count} people on this page`;

/** Previous and Next for the people list. */
export function ListPager({ state, count, next, ...rest }: ListPagerProps): JSX.Element {
  const previous = usePreviousPage(state, next);
  return (
    <Pager
      label="Pages of people"
      countText={countText(count)}
      onFirstPage={state.after === null}
      previous={previous}
      next={next}
      {...rest}
    />
  );
}
