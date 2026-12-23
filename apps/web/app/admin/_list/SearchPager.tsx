'use client';

import type { JSX } from 'react';
import { usePreviousPage } from './navigation';
import { Pager } from './Pager';
import type { Paging } from './paging';
import type { SearchState } from './search-state';

export interface SearchPagerProps {
  /** Names the pager for screen readers, as "Pages of groups". */
  label: string;
  countText: string;
  /** Where this tab keeps the list's trail of pages. */
  trail: string;
  state: SearchState;
  hrefOf: (state: SearchState) => string;
  next: string | null;
  pending: boolean;
  paging: Paging<SearchState>;
}

/** Previous and Next for a list that has a search and no other filters. */
export function SearchPager(props: SearchPagerProps): JSX.Element {
  const { label, countText, trail, state, hrefOf, next, pending, paging } = props;
  const filters = hrefOf({ ...state, after: null });
  const previous = usePreviousPage({ key: trail, filters, after: state.after, next });
  return (
    <Pager
      label={label}
      countText={countText}
      onFirstPage={state.after === null}
      previous={previous}
      next={next}
      pending={pending}
      paging={paging.paging}
      onPage={paging.page}
    />
  );
}
