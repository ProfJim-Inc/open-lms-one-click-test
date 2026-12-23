import 'server-only';
import { GroupParams, type Group, type GroupMember } from '@open-lms/contracts';
import { fetchGroupMembers, loadGroup } from '../../../../../_api/groups';
import { loadPage, type PageLoad } from '../../../../_list/load-page';
import { problemOf, type ListProblem } from '../../../../_list/problem';
import type { SearchState } from '../../../../_list/search-state';
import { membersApiQuery } from '../_list/list-state';

/** What the list draws for one member. */
export interface MemberRow {
  id: string;
  name: string | null;
  email: string;
  status: GroupMember['status'];
  sources: string[];
}
export type MembersView = PageLoad<SearchState, MemberRow>;

export type GroupView =
  | { kind: 'group'; group: Group; members: MembersView }
  /** No such group: deleted, never there, or an address that is not a group's. */
  | { kind: 'missing' }
  | { kind: 'problem'; problem: ListProblem };

const toRow = ({ id, displayName, email, status, sources }: GroupMember): MemberRow => ({
  id,
  name: displayName,
  email,
  status,
  sources,
});

async function loadMembers(id: string, state: SearchState): Promise<MembersView> {
  const view = await loadPage(state, (asked) => fetchGroupMembers(id, membersApiQuery(asked)));
  return view.kind === 'rows' ? { ...view, rows: view.rows.map(toRow) } : view;
}

/** One group and a page of its members, or the reason there is none. */
export async function loadGroupView(rawId: unknown, state: SearchState): Promise<GroupView> {
  const params = GroupParams.safeParse({ id: rawId });
  if (!params.success) {
    return { kind: 'missing' };
  }
  const { id } = params.data;
  const [group, members] = await Promise.all([loadGroup(id), loadMembers(id, state)]);
  if (group.ok) {
    return { kind: 'group', group: group.data, members };
  }
  return group.kind === 'not_found'
    ? { kind: 'missing' }
    : { kind: 'problem', problem: problemOf(group) };
}
