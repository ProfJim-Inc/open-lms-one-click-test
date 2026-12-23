// The audit API carries names and ids as strings. Name the whole organisation explicitly.
export const auditUnit = (id: string | null): string => id ?? 'organisation';

export type RoleDetails = { role: string; mappingId?: string };
export type UnitRoleDetails = RoleDetails & { unitId: string };
export type MappingDetails = { groupPath: string; role: string; orgUnitId: string };
export type MappingUpdate = MappingDetails & {
  previousGroupPath: string;
  previousRole: string;
  previousOrgUnitId: string;
};

const ROLE_NAME = /^[a-z][a-z0-9_]{0,63}$/;
const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function oneOf<T extends string>(allowed: readonly T[], value: unknown, what: string): T {
  if (!allowed.includes(value as T)) {
    throw new Error(`audit: ${what} is not one of the allowed names`);
  }
  return value as T;
}

export function roleName(value: unknown): string {
  if (typeof value !== 'string' || !ROLE_NAME.test(value)) {
    throw new Error('audit: a role is recorded by its name only');
  }
  return value;
}

export function id(value: unknown): string {
  if (typeof value !== 'string' || !ID.test(value)) {
    throw new Error('audit: expected an id');
  }
  return value;
}

const unit = (value: string) => (value === 'organisation' ? value : id(value));

function isGroupKey(value: string): boolean {
  if (value.startsWith('/')) {
    return value
      .slice(1)
      .split('/')
      .every((part) => part.trim().length > 0);
  }
  return /^saml:[\w-]+:\s*\S/u.test(value);
}

function path(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length > 512 ||
    /[\p{Cc}\p{Cs}\u2028\u2029]/u.test(value) ||
    !isGroupKey(value)
  ) {
    throw new Error('audit: expected a group path');
  }
  return value;
}

export function role(given: RoleDetails): RoleDetails {
  const role = roleName(given.role);
  return given.mappingId === undefined ? { role } : { role, mappingId: id(given.mappingId) };
}

export function unitRole(given: UnitRoleDetails): UnitRoleDetails {
  return { ...role(given), unitId: id(given.unitId) };
}

export function mapping(given: MappingDetails): MappingDetails {
  return {
    groupPath: path(given.groupPath),
    role: roleName(given.role),
    orgUnitId: unit(given.orgUnitId),
  };
}

export function mappingUpdate(given: MappingUpdate): MappingUpdate {
  return {
    ...mapping(given),
    previousGroupPath: path(given.previousGroupPath),
    previousRole: roleName(given.previousRole),
    previousOrgUnitId: unit(given.previousOrgUnitId),
  };
}
