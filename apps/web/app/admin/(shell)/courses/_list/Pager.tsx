'use client';

import type { JSX } from 'react';
import { usePreviousPage } from '../../../_list/navigation';
import { Pager as SharedPager } from '../../../_list/Pager';

export interface PagerProps {
  /** Names the pages for assistive tech, such as "Pages of courses". */
  label: string;
  /** What this page holds. The API gives no total, so none is claimed. */
  count: string;
  /** The list's address without the page position. */
  filters: string;
  after: string | null;
  next: string | null;
  pending: boolean;
  onPage: (after: string | null) => void;
}

// Each list keeps its own trail, so opening a course does not lose the way back in the list.
const trailKey = (filters: string): string => `lms_trail:${filters.split('?')[0]}`;

/** Previous and Next for the courses and for the learners of one. */
export function Pager(props: PagerProps): JSX.Element {
  const { label, count, filters, after, next, pending, onPage } = props;
  const previous = usePreviousPage({ key: trailKey(filters), filters, after, next });
  return (
    <SharedPager
      label={label}
      countText={count}
      onFirstPage={after === null}
      previous={previous}
      next={next}
      pending={pending}
      paging={null}
      onPage={(_step, to) => (pending ? undefined : onPage(to))}
    />
  );
}
