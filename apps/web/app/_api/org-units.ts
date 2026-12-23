import 'server-only';
import {
  OrgUnit,
  OrgUnitList,
  OrgUnitMemberList,
  OrgUnitMemberRemoved,
  OrgUnitMembership,
  ORG_UNIT_PAGE_DEFAULT,
  UnitRoleHolderList,
  type CreateOrgUnitBody,
  type UpdateOrgUnitBody,
} from '@open-lms/contracts';
import { z } from 'zod';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const UNITS = '/org-units';
const one = (id: string): string => `${UNITS}/${encodeURIComponent(id)}`;

export interface UnitsQuery {
  /** Left out: the top of what the caller may see. */
  parentId?: string;
  q?: string;
  cursor?: string;
  limit?: number;
}

export interface MembersQuery {
  /** True: the people of every unit below too. */
  descendants?: boolean;
  q?: string;
  cursor?: string;
  limit?: number;
}

type QueryValue = string | number | boolean | null | undefined;

function queryOf(values: Record<string, QueryValue>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== false) {
      query.set(key, String(value));
    }
  }
  return query.toString();
}

const withLimit = (limit: number | undefined): number => limit ?? ORG_UNIT_PAGE_DEFAULT;

/** The top of the tree, the units under one unit, or a search by name. */
export const fetchUnits = (
  { parentId, q, cursor, limit }: UnitsQuery,
  session?: ApiSession,
): Promise<ApiResult<OrgUnitList>> =>
  callAdminApi(
    {
      path: `${UNITS}?${queryOf({ parentId, q, cursor, limit: withLimit(limit) })}`,
      shape: OrgUnitList,
    },
    session,
  );

export const fetchUnit = (id: string, session?: ApiSession): Promise<ApiResult<OrgUnit>> =>
  callAdminApi({ path: one(id), shape: OrgUnit }, session);

export const fetchMembers = (
  id: string,
  { descendants, q, cursor, limit }: MembersQuery,
  session?: ApiSession,
): Promise<ApiResult<OrgUnitMemberList>> =>
  callAdminApi(
    {
      path: `${one(id)}/members?${queryOf({ descendants, q, cursor, limit: withLimit(limit) })}`,
      shape: OrgUnitMemberList,
    },
    session,
  );

/** Who holds a role over exactly this unit. Needs `roles.manage` across the organisation. */
export const fetchManagers = (
  id: string,
  cursor: string | null,
  session?: ApiSession,
): Promise<ApiResult<UnitRoleHolderList>> =>
  callAdminApi(
    {
      path: `${one(id)}/roles?${queryOf({ cursor, limit: ORG_UNIT_PAGE_DEFAULT })}`,
      shape: UnitRoleHolderList,
    },
    session,
  );

export const createUnit = (
  body: CreateOrgUnitBody,
  session?: ApiSession,
): Promise<ApiResult<OrgUnit>> =>
  callAdminApi({ method: 'POST', path: UNITS, body, shape: OrgUnit }, session);

/** Renames or moves a unit: send only what changes. */
export const updateUnit = (
  id: string,
  body: UpdateOrgUnitBody,
  session?: ApiSession,
): Promise<ApiResult<OrgUnit>> =>
  callAdminApi({ method: 'PATCH', path: one(id), body, shape: OrgUnit }, session);

// The API answers a delete with no body, which reads as null.
export const deleteUnit = (id: string, session?: ApiSession): Promise<ApiResult<null>> =>
  callAdminApi({ method: 'DELETE', path: one(id), shape: z.null() }, session);

const member = (id: string, userId: string): string =>
  `${one(id)}/members/${encodeURIComponent(userId)}`;

/** Places a person in the unit by hand. Placing them again changes nothing. */
export const placeMember = (
  id: string,
  userId: string,
  session?: ApiSession,
): Promise<ApiResult<OrgUnitMembership>> =>
  callAdminApi({ method: 'PUT', path: member(id, userId), shape: OrgUnitMembership }, session);

/** Removes the place given by hand. A place a sync gave stays, and is named in the answer. */
export const removeMember = (
  id: string,
  userId: string,
  session?: ApiSession,
): Promise<ApiResult<OrgUnitMemberRemoved>> =>
  callAdminApi(
    { method: 'DELETE', path: member(id, userId), shape: OrgUnitMemberRemoved },
    session,
  );
