import { GroupMembersQuery, GroupsQuery } from '@open-lms/contracts';
import {
  parseSearchState,
  refusedSearch,
  searchApiQuery,
  searchHref,
  type AddressParams,
  type SearchState,
} from '../../../../_list/search-state';

export const GROUPS_PATH = '/admin/people/groups';
export const PAGE_SIZE = 50;
/** Where this tab keeps the trail of pages of the groups list. */
export const GROUPS_TRAIL = 'lms_groups_trail';

export const groupHref = (id: string): string => `${GROUPS_PATH}/${id}`;

/** The groups list: a search and a page. */
export const parseGroupsState = (params: AddressParams): SearchState =>
  parseSearchState(params, GroupsQuery.shape);
export const groupsSearchRefused = (params: AddressParams): boolean =>
  refusedSearch(GroupsQuery.shape.q, params);
export const groupsHref = (state: SearchState): string => searchHref(GROUPS_PATH, state);
export const groupsApiQuery = (state: SearchState): string => searchApiQuery(state, PAGE_SIZE);

/** One group's members: a search and a page, in the group's own address. */
export const parseMembersState = (params: AddressParams): SearchState =>
  parseSearchState(params, GroupMembersQuery.shape);
export const membersSearchRefused = (params: AddressParams): boolean =>
  refusedSearch(GroupMembersQuery.shape.q, params);
export const membersHref = (groupId: string, state: SearchState): string =>
  searchHref(groupHref(groupId), state);
export const membersApiQuery = (state: SearchState): string => searchApiQuery(state, PAGE_SIZE);
/** Each group's members have their own trail, so Previous never leads into another group. */
export const membersTrail = (groupId: string): string => `lms_group_members_trail_${groupId}`;
