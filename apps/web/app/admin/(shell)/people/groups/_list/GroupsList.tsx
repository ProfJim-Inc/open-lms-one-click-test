'use client';

import { GROUP_LIMITS } from '@open-lms/contracts';
import { EmptyState, Notice, SearchIcon, UsersIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ListSearch } from '../../../../_list/ListSearch';
import { useListNavigation, type Navigate } from '../../../../_list/navigation';
import { useCleanAddress, usePaging } from '../../../../_list/paging';
import { ProblemCard } from '../../../../_list/ProblemCard';
import { SearchPager } from '../../../../_list/SearchPager';
import { searchable, type SearchState } from '../../../../_list/search-state';
import * as S from '../../../../_list/styles';
import { ActionLink, Card, VisuallyHidden } from '../../../../_ui/parts';
import { GroupResults } from './GroupResults';
import { GROUPS_PATH, GROUPS_TRAIL, groupsHref } from './list-state';
import type { GroupsView } from './load';

export interface GroupsListProps {
  view: GroupsView;
  refusedSearch: boolean;
  deleted: boolean;
}

const RECOVERED = 'That page link no longer works, so this is the first page.';
const REFUSED_SEARCH =
  'That search could not be run, so every group is shown. A search can be up to 100 characters.';
const DELETED = 'The group was deleted. Its people were not.';

const groupsText = (count: number): string => (count === 1 ? '1 group' : `${count} groups`);

function Empty({ state }: { state: SearchState }): JSX.Element {
  if (state.after !== null) {
    return (
      <EmptyState
        icon={<UsersIcon />}
        title="No more groups"
        body="This page is past the end of the list."
        action={
          <ActionLink href={groupsHref({ ...state, after: null })}>Go to the first page</ActionLink>
        }
      />
    );
  }
  if (state.q !== null) {
    return (
      <EmptyState
        icon={<SearchIcon />}
        title="No groups match that search"
        body={`Nothing was found for \u201c${state.q}\u201d. Try a different name.`}
        action={<ActionLink href={GROUPS_PATH}>Clear search</ActionLink>}
      />
    );
  }
  return (
    <EmptyState
      icon={<UsersIcon />}
      title="No groups yet"
      body="Groups you make, and groups a sync keeps, are listed here."
    />
  );
}

function AddressNotice({ view, refusedSearch, deleted }: GroupsListProps) {
  // Two of these say which groups are shown instead, so they need groups to be shown.
  const listed = view.kind === 'rows';
  const lines = [
    deleted && DELETED,
    listed && view.recovered && RECOVERED,
    listed && refusedSearch && REFUSED_SEARCH,
  ];
  const text = lines.find((line): line is string => typeof line === 'string');
  if (text === undefined) {
    return null;
  }
  return (
    <Notice tone={text === DELETED ? 'info' : 'warning'} role="status">
      {text}
    </Notice>
  );
}

function GroupSearch({ state, go }: { state: SearchState; go: Navigate<SearchState> }) {
  return (
    <S.SearchOnly role="search" aria-label="Groups">
      <ListSearch
        query={state.q}
        onQuery={(q) => go((asked) => ({ ...asked, q, after: null }), 'replace')}
        label="Search groups by name"
        placeholder="Search by name"
        maxLength={GROUP_LIMITS.search}
      />
    </S.SearchOnly>
  );
}

/** What stands where the list goes: the groups, that there are none, or why they are missing. */
function Shown({ view, busy }: { view: GroupsView; busy: boolean }): JSX.Element {
  if (view.kind === 'problem') {
    return (
      <div role="alert">
        <ProblemCard problem={view.problem} rows="groups" clearHref={GROUPS_PATH} />
      </div>
    );
  }
  return view.rows.length > 0 ? (
    <GroupResults groups={view.rows} busy={busy} />
  ) : (
    <Card>
      <Empty state={view.state} />
    </Card>
  );
}

/**
 * The groups list: search, one page of groups and the way to the next. When a page cannot be
 * loaded only its place changes, so what was typed and where focus is stay.
 */
export function GroupsList(props: GroupsListProps): JSX.Element {
  const { view, refusedSearch, deleted } = props;
  const { state } = view;
  const listed = view.kind === 'rows' ? view : null;
  const { pending, go } = useListNavigation(state, groupsHref);
  const paging = usePaging(view, go, pending);
  useCleanAddress(
    deleted || (listed !== null && (listed.recovered || refusedSearch)),
    groupsHref(state),
  );
  return (
    <S.ListStack>
      {searchable(view) ? <GroupSearch state={state} go={paging.change} /> : null}
      <AddressNotice view={view} refusedSearch={refusedSearch} deleted={deleted} />
      <S.Results ref={paging.results} tabIndex={-1} role="region" aria-label="Groups list">
        <Shown view={view} busy={pending} />
      </S.Results>
      {listed?.rows.length ? (
        <SearchPager
          label="Pages of groups"
          countText={`${groupsText(listed.rows.length)} on this page`}
          trail={GROUPS_TRAIL}
          hrefOf={groupsHref}
          {...{ state, next: listed.next, pending, paging }}
        />
      ) : null}
      <VisuallyHidden role="status">
        {pending ? 'Loading groups.' : listed && `${groupsText(listed.rows.length)} shown.`}
      </VisuallyHidden>
    </S.ListStack>
  );
}
