import type { JSX } from 'react';
import { Skeleton } from '../../../motion/Skeleton';
import { PagerGroup, PaginationRoot } from './Pagination.styles';

export interface PaginationSkeletonProps {
  /** Match a pager that shows rows per page (`onPageSizeChange`). Default true. */
  withPageSize?: boolean;
}

/** The pager row while its total loads: same parts and height, so the footer never jumps. */
export function PaginationSkeleton({ withPageSize = true }: PaginationSkeletonProps): JSX.Element {
  return (
    <PaginationRoot as="div" aria-hidden="true">
      <Skeleton variant="text" width={112} />
      <PagerGroup>
        {withPageSize ? <Skeleton width={64} height={32} radius={8} /> : null}
        <Skeleton variant="text" width={72} />
        <Skeleton width={32} height={32} radius={8} />
        <Skeleton width={32} height={32} radius={8} />
      </PagerGroup>
    </PaginationRoot>
  );
}
