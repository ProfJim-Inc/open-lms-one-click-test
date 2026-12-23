import type { JSX } from 'react';
import {
  defaultPaginationLabels,
  Pagination,
  pageCount,
  pageWindow,
} from '../../navigation/Pagination';
import type { PageWindow } from '../../navigation/Pagination';
import { isEndOfList } from './remoteModel';
import { FooterPager } from './RemoteSearchSelect.styles';
import type { RemoteSelectState } from './useRemoteSelect';

function rangeText(known: PageWindow | null, end: boolean): string {
  if (known) {
    return defaultPaginationLabels.range(known);
  }
  return end ? 'End of list' : '';
}

// The known total describes the loaded page only when it covers it; otherwise the text falls back
// to the unknown-total form ("Page 3"), never a clamped page number.
function knownWindow(page: number, pageSize: number, total: number | null): PageWindow | null {
  if (total === null || page > pageCount(total, pageSize)) {
    return null;
  }
  return pageWindow({ page, pageSize, total });
}

/**
 * Result pages under the list, reusing Pagination. The loader's `hasMore` decides Next even when a
 * total is known, so Pagination runs in its unknown-total mode and the known total only feeds the text.
 */
export function RemoteFooter({ state }: { state: RemoteSelectState }): JSX.Element {
  const { remote, page, pageSize } = state;
  const end = isEndOfList(remote);
  const known = knownWindow(page, pageSize, remote.total);
  return (
    <FooterPager>
      <Pagination
        page={page}
        pageSize={pageSize}
        total={null}
        hasNextPage={remote.hasMore}
        onPageChange={state.setPage}
        labels={{
          nav: 'Result pages',
          range: () => rangeText(known, end),
          page: (view) => defaultPaginationLabels.page(known ?? view),
        }}
      />
    </FooterPager>
  );
}
