'use client';

import { EmptyState, Notice, SearchIcon, UsersIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { SearchState } from '../../../../_list/search-state';
import { ActionLink } from '../../../../_ui/parts';
import { membersHref } from '../_list/list-state';

const RECOVERED = 'That page link no longer works, so this is the first page.';
const REFUSED_SEARCH =
  'That search could not be run, so everyone is shown. A search can be up to 100 characters.';

/** Why a page of members is empty, with the way back to some. */
export function NoMembers({ groupId, state }: { groupId: string; state: SearchState }) {
  if (state.after !== null) {
    const href = membersHref(groupId, { ...state, after: null });
    return (
      <EmptyState
        icon={<UsersIcon />}
        title="No more people"
        body="This page is past the end of the list."
        action={<ActionLink href={href}>Go to the first page</ActionLink>}
      />
    );
  }
  if (state.q !== null) {
    const href = membersHref(groupId, { q: null, after: null });
    return (
      <EmptyState
        icon={<SearchIcon />}
        title="No members match that search"
        body={`Nothing was found for \u201c${state.q}\u201d. Try a different name or email.`}
        action={<ActionLink href={href}>Clear search</ActionLink>}
      />
    );
  }
  return (
    <EmptyState
      icon={<UsersIcon />}
      title="Nobody is in this group yet"
      body="People in the group are listed here."
    />
  );
}

/** What the address asked for that could not be shown, and what is shown instead. */
export function AddressNotice(props: {
  recovered: boolean;
  refusedSearch: boolean;
}): JSX.Element | null {
  if (!props.recovered && !props.refusedSearch) {
    return null;
  }
  return (
    <Notice tone="warning" role="status">
      {props.recovered ? RECOVERED : REFUSED_SEARCH}
    </Notice>
  );
}
