import 'server-only';
import {
  Group,
  GroupMembersAdded,
  GroupMembersPage,
  GroupMembersRemoved,
  GroupsOfPersonPage,
  GroupsPage,
  type GroupChangesBody,
  type NewGroupBody,
} from '@open-lms/contracts';
import { cache } from 'react';
import { z } from 'zod';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const GROUPS = '/groups';
const one = (id: string): string => `${GROUPS}/${encodeURIComponent(id)}`;

/** One page of groups. `query` is the API's own query string (see the list state). */
export const fetchGroups = (query: string, session?: ApiSession): Promise<ApiResult<GroupsPage>> =>
  callAdminApi({ path: `${GROUPS}?${query}`, shape: GroupsPage }, session);

export const fetchGroup = (id: string, session?: ApiSession): Promise<ApiResult<Group>> =>
  callAdminApi({ path: one(id), shape: Group }, session);

/** One group for the current request. React caches it, so a page asks once. */
export const loadGroup = cache((id: string): Promise<ApiResult<Group>> => fetchGroup(id));

/** One page of a group's members. `query` is the API's own query string. */
export const fetchGroupMembers = (
  id: string,
  query: string,
  session?: ApiSession,
): Promise<ApiResult<GroupMembersPage>> =>
  callAdminApi({ path: `${one(id)}/members?${query}`, shape: GroupMembersPage }, session);

/** The groups one person is in. `query` is the API's own query string. */
export const fetchGroupsOfPerson = (
  personId: string,
  query: string,
  session?: ApiSession,
): Promise<ApiResult<GroupsOfPersonPage>> =>
  callAdminApi(
    { path: `/people/${encodeURIComponent(personId)}/groups?${query}`, shape: GroupsOfPersonPage },
    session,
  );

export const createGroup = (body: NewGroupBody, session?: ApiSession): Promise<ApiResult<Group>> =>
  callAdminApi({ method: 'POST', path: GROUPS, body, shape: Group }, session);

export const updateGroup = (
  id: string,
  changes: GroupChangesBody,
  session?: ApiSession,
): Promise<ApiResult<Group>> =>
  callAdminApi({ method: 'PATCH', path: one(id), body: changes, shape: Group }, session);

export const deleteGroup = (id: string, session?: ApiSession): Promise<ApiResult<null>> =>
  callAdminApi({ method: 'DELETE', path: one(id), shape: z.null() }, session);

export const addGroupMembers = (
  id: string,
  personIds: string[],
  session?: ApiSession,
): Promise<ApiResult<GroupMembersAdded>> =>
  callAdminApi(
    {
      method: 'POST',
      path: `${one(id)}/members/add`,
      body: { personIds },
      shape: GroupMembersAdded,
    },
    session,
  );

export const removeGroupMembers = (
  id: string,
  personIds: string[],
  session?: ApiSession,
): Promise<ApiResult<GroupMembersRemoved>> =>
  callAdminApi(
    {
      method: 'POST',
      path: `${one(id)}/members/remove`,
      body: { personIds },
      shape: GroupMembersRemoved,
    },
    session,
  );
