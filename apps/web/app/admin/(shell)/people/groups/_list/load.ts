import 'server-only';
import type { Group } from '@open-lms/contracts';
import { fetchGroups } from '../../../../../_api/groups';
import { loadPage, type PageLoad } from '../../../../_list/load-page';
import type { SearchState } from '../../../../_list/search-state';
import { groupsApiQuery } from './list-state';

/** What the list draws for one group. */
export interface GroupRow {
  id: string;
  name: string;
  source: string;
  memberCount: number;
}

export type GroupsView = PageLoad<SearchState, GroupRow>;

const toRow = ({ id, name, source, memberCount }: Group): GroupRow => ({
  id,
  name,
  source,
  memberCount,
});

/** One page of groups for the state in the address, or the reason there is none. */
export async function loadGroups(state: SearchState): Promise<GroupsView> {
  const view = await loadPage(state, (asked) => fetchGroups(groupsApiQuery(asked)));
  return view.kind === 'rows' ? { ...view, rows: view.rows.map(toRow) } : view;
}
