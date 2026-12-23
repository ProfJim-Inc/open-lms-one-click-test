'use client';

import { MAX_SEARCH_LENGTH } from '@open-lms/contracts';
import { BookIcon, EmptyState, Notice, SearchField } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import { ActionLink, Card } from '../../../../_ui/parts';
import type { AreaName } from '../../_list/areas';
import { useSearchBox } from '../../_list/CourseToolbar';
import { filterKey, listHref, withFilters, type ListState } from '../../_list/list-state';
import { useListNavigation, type ListNavigation } from '../../_list/navigation';
import { Pager } from '../../_list/Pager';
import * as S from '../../_list/styles';
import { PATHS_COPY as C, pathsOnPage } from '../_copy/paths';
import { PATH_REPORTS_PATH, PATHS_PATH } from './list-state';
import type { PathsView } from './load';
import { PathCards, PathRows } from './PathCards';

function Empty({ searched, area }: { searched: boolean; area: AreaName }): JSX.Element {
  const none = area === 'library' ? C.emptyBody : C.emptyReportBody;
  return (
    <Card>
      <EmptyState
        icon={<BookIcon />}
        title={searched ? C.noMatchTitle : C.emptyTitle}
        body={searched ? C.noMatchBody : none}
        action={searched ? <ActionLink href={PATHS_PATH}>{C.clear}</ActionLink> : undefined}
      />
    </Card>
  );
}

function Search({ state, go }: { state: ListState; go: ListNavigation['go'] }): JSX.Element {
  const { text, search } = useSearchBox(state.q, (q) =>
    go((asked) => withFilters(asked, { q }), 'replace'),
  );
  return (
    <S.Toolbar role="search">
      <S.Find>
        <SearchField
          aria-label={C.search}
          placeholder={C.searchHint}
          size="md"
          value={text}
          maxLength={MAX_SEARCH_LENGTH}
          debounceMs={350}
          onChange={search}
          onSearch={search}
        />
      </S.Find>
    </S.Toolbar>
  );
}

/** Moves focus to the paths after a page change, so a keyboard user is not left behind. */
function useFocusAfterPaging(after: string | null) {
  const list = useRef<HTMLUListElement>(null);
  const paged = useRef(false);
  useEffect(() => {
    if (paged.current) {
      paged.current = false;
      list.current?.focus();
    }
  }, [after]);
  return { list, paged };
}

export interface PathsListProps {
  view: Extract<PathsView, { kind: 'paths' }>;
  area: AreaName;
  refusedSearch: boolean;
}

/** The paths of one page, with the way to search and to go on. */
export function PathsList({ view, area, refusedSearch }: PathsListProps): JSX.Element {
  const { state, paths, next, recovered } = view;
  const base = area === 'library' ? PATHS_PATH : PATH_REPORTS_PATH;
  const { pending, go } = useListNavigation(state, base);
  const { list, paged } = useFocusAfterPaging(state.after);
  useEffect(() => {
    // The address dropped a refused value or a stale page: show the address that was used.
    if (recovered || refusedSearch) {
      window.history.replaceState(null, '', listHref(state, base));
    }
  }, [recovered, refusedSearch, state, base]);
  const Paths = area === 'library' ? PathCards : PathRows;
  return (
    <S.ListStack>
      {area === 'library' ? <Search state={state} go={go} /> : null}
      {recovered ? <Notice tone="info">{C.recovered}</Notice> : null}
      {refusedSearch ? <Notice tone="warning">{C.refusedSearch}</Notice> : null}
      {paths.length === 0 ? (
        <Empty searched={state.q !== null} area={area} />
      ) : (
        <Paths ref={list} paths={paths} busy={pending} />
      )}
      <Pager
        label={C.pages}
        count={paths.length === 0 ? '' : pathsOnPage(paths.length)}
        filters={filterKey(state, base)}
        after={state.after}
        next={next}
        pending={pending}
        onPage={(after) => {
          paged.current = true;
          go((asked) => ({ ...asked, after }), 'push');
        }}
      />
    </S.ListStack>
  );
}
