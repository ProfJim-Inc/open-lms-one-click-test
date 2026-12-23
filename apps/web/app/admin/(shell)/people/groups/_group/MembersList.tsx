'use client';

import { GROUP_LIMITS, type Group } from '@open-lms/contracts';
import { ConfirmDialog } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ListSearch } from '../../../../_list/ListSearch';
import { useListNavigation, type Navigate } from '../../../../_list/navigation';
import { usePaging } from '../../../../_list/paging';
import { ProblemCard } from '../../../../_list/ProblemCard';
import { SearchPager } from '../../../../_list/SearchPager';
import { searchable, type SearchState } from '../../../../_list/search-state';
import * as L from '../../../../_list/styles';
import { VisuallyHidden } from '../../../../_ui/parts';
import { memberCount, removeText } from '../_copy/groups';
import { groupHref, membersHref, membersTrail } from '../_list/list-state';
import { ChangeMessage } from './ChangeMessage';
import type { MemberRow, MembersView } from './load';
import { MemberResults } from './MemberResults';
import { AddressNotice, NoMembers } from './MembersNotices';
import type { GroupAbilities } from './rules';
import type { GroupChanges } from './useGroupChanges';
import { useRemoveMember, type RemoveMember } from './useRemoveMember';

export interface MembersListProps {
  group: Group;
  view: MembersView;
  abilities: GroupAbilities;
  changes: GroupChanges;
  refusedSearch: boolean;
}

interface RemoveDialogProps {
  removal: RemoveMember;
  busy: boolean;
  canAddBack: boolean;
}

function RemoveDialog({ removal, busy, canAddBack }: RemoveDialogProps): JSX.Element {
  return (
    <ConfirmDialog
      open={removal.open}
      tone="danger"
      title={`Remove ${removal.name} from this group?`}
      message={removeText(canAddBack)}
      confirmLabel="Remove"
      loading={busy}
      onClose={removal.close}
      onConfirm={removal.confirm}
    />
  );
}

interface MemberSearchProps {
  query: string | null;
  change: Navigate<SearchState>;
}

function MemberSearch({ query, change }: MemberSearchProps): JSX.Element {
  return (
    <L.SearchOnly role="search" aria-label="Members">
      <ListSearch
        query={query}
        onQuery={(q) => change((asked) => ({ ...asked, q, after: null }), 'replace')}
        label="Search members by name or email"
        placeholder="Search by name or email"
        maxLength={GROUP_LIMITS.search}
      />
    </L.SearchOnly>
  );
}

interface ShownProps extends Pick<MembersListProps, 'group' | 'view' | 'abilities'> {
  busy: boolean;
  onRemove: (member: MemberRow) => void;
}

/** What stands where the list goes: the people, that there are none, or why they are missing. */
function Shown({ group, view, ...rest }: ShownProps): JSX.Element {
  if (view.kind === 'problem') {
    return (
      <div role="alert">
        <ProblemCard problem={view.problem} rows="members" clearHref={groupHref(group.id)} />
      </div>
    );
  }
  return view.rows.length > 0 ? (
    <MemberResults members={view.rows} {...rest} />
  ) : (
    <NoMembers groupId={group.id} state={view.state} />
  );
}

/**
 * The group's people: search, one page of them, removing one, and the way to the next page. When
 * a page cannot be loaded only its place changes, so what was typed and where focus is stay.
 */
export function MembersList(props: MembersListProps): JSX.Element {
  const { group, view, abilities, changes, refusedSearch } = props;
  const { state } = view;
  const listed = view.kind === 'rows' ? view : null;
  const hrefOf = (asked: SearchState): string => membersHref(group.id, asked);
  const { pending, go } = useListNavigation(state, hrefOf);
  const paging = usePaging(view, go, pending);
  const removal = useRemoveMember({ group, changes, list: paging.results, shown: view });
  return (
    <L.ListStack>
      {searchable(view) ? <MemberSearch query={state.q} change={paging.change} /> : null}
      {listed ? <AddressNotice recovered={listed.recovered} refusedSearch={refusedSearch} /> : null}
      <ChangeMessage changes={changes} place="members" />
      <L.Results ref={paging.results} tabIndex={-1} role="region" aria-label="Members list">
        <Shown {...{ group, view, abilities }} busy={pending} onRemove={removal.ask} />
      </L.Results>
      {listed?.rows.length ? (
        <SearchPager
          label="Pages of members"
          countText={`${memberCount(listed.rows.length)} on this page`}
          trail={membersTrail(group.id)}
          {...{ state, hrefOf, next: listed.next, pending, paging }}
        />
      ) : null}
      <VisuallyHidden role="status">
        {pending ? 'Loading members.' : listed && `${memberCount(listed.rows.length)} shown.`}
      </VisuallyHidden>
      <RemoveDialog
        removal={removal}
        busy={changes.pending === 'members'}
        canAddBack={abilities.add}
      />
    </L.ListStack>
  );
}
