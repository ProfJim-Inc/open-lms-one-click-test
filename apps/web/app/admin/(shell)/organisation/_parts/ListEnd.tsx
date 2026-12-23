'use client';

import { Button } from '@open-lms/maker-ui';
import type { JSX, RefObject } from 'react';
import type { Pages } from '../_data/usePages';
import { InlineProblem } from './InlineProblem';
import { useMoreFocus } from './useMoreFocus';

interface ListEndProps {
  pages: Pick<Pages<unknown>, 'items' | 'hasMore' | 'problem' | 'status' | 'more'>;
  moreLabel: string;
  /** The list it ends, when it has a row for each item in their order: see `useMoreFocus`. */
  list?: RefObject<HTMLElement | null>;
}

/** What ends a list read page by page: the way to more of it, or why there is none. */
export function ListEnd({ pages, moreLabel, list }: ListEndProps): JSX.Element | null {
  const { hasMore, problem, status } = pages;
  const more = useMoreFocus(list, pages);
  if (problem) {
    return <InlineProblem problem={problem} onRetry={more} />;
  }
  return hasMore ? (
    <Button variant="secondary" loading={status === 'loading'} onClick={more}>
      {moreLabel}
    </Button>
  ) : null;
}
