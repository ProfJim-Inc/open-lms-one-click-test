import 'server-only';
import {
  UnitRoleGrant,
  UnitRoleHolderList,
  UnitRoleRemoved,
  type UnitRole,
} from '@open-lms/contracts';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const one = (id: string): string => `/org-units/${encodeURIComponent(id)}`;
const roleOf = (unitId: string, role: UnitRole, userId: string): string =>
  `${one(unitId)}/roles/${role}/people/${encodeURIComponent(userId)}`;

/** The people who hold a role over exactly this unit, one page. */
export const fetchUnitRoleHolders = (
  id: string,
  limit: number,
  session?: ApiSession,
): Promise<ApiResult<UnitRoleHolderList>> =>
  callAdminApi(
    {
      path: `${one(id)}/roles?${new URLSearchParams({ limit: String(limit) })}`,
      shape: UnitRoleHolderList,
    },
    session,
  );

export const giveUnitRole = (
  unitId: string,
  role: UnitRole,
  userId: string,
  session?: ApiSession,
): Promise<ApiResult<UnitRoleGrant>> =>
  callAdminApi(
    { method: 'PUT', path: roleOf(unitId, role, userId), shape: UnitRoleGrant },
    session,
  );

export const removeUnitRole = (
  unitId: string,
  role: UnitRole,
  userId: string,
  session?: ApiSession,
): Promise<ApiResult<UnitRoleRemoved>> =>
  callAdminApi(
    { method: 'DELETE', path: roleOf(unitId, role, userId), shape: UnitRoleRemoved },
    session,
  );
