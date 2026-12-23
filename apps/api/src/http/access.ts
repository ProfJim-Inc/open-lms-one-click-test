import { type Request, type Response } from 'express';
import { type Permission, type UnitPermission } from '@open-lms/contracts';
import { type UnitScope } from '@open-lms/db';
import { type Principal } from '../auth/principal.js';
import { ApiError } from '../errors.js';

export type Authenticate = (req: Request) => Promise<Principal>;

/** Holders of the permission across the organisation, and holders over the unit asked about. */
export interface UnitAccess {
  permission: UnitPermission;
  over: 'unit';
}
export const overUnits = (permission: UnitPermission): UnitAccess => ({ permission, over: 'unit' });

/** The units a person may reach with this access, or nothing when they hold it nowhere. */
export function scopeOf(principal: Principal, { permission }: UnitAccess): UnitScope | undefined {
  const { organisationId } = principal;
  if (principal.permissions.includes(permission)) {
    return { organisationId, units: 'all' };
  }
  const held = (principal.unitRoles ?? [])
    .filter((role) => role.permissions.includes(permission))
    .map((role) => role.orgUnitId);
  return held.length > 0 ? { organisationId, units: [...new Set(held)] } : undefined;
}

/** One permission that opens a route: across the organisation, or over units too. */
export type Rule = Permission | UnitAccess;

/** Holders of any one of these. For a page made of parts that each rule opens. */
export interface AnyOf {
  anyOf: readonly Rule[];
}
export const anyOf = (...rules: [Rule, Rule, ...Rule[]]): AnyOf => ({ anyOf: rules });

/**
 * `public` needs no sign-in, `signed-in` any active person, a permission only those who hold it
 * across the organisation. `overUnits(permission)` also lets in a person who holds it over some
 * unit; the handler then gets a `scope` and has to pass it to whatever it reads. `anyOf(...)` lets
 * in a holder of any of its rules; the handler gets `scopes`, one for each unit rule the caller
 * holds somewhere, and a part whose permission is missing there must not be read.
 */
export type Access = 'public' | 'signed-in' | Rule | AnyOf;

/** For an `anyOf` route: the units the caller may reach with each unit permission they hold. */
export type Scopes = Partial<Record<UnitPermission, UnitScope>>;

/** What a handler is handed for the access its route declares, besides who is calling. */
export interface Reach<A extends Access> {
  scope: A extends UnitAccess ? UnitScope : undefined;
  scopes: A extends AnyOf ? Scopes : undefined;
}

/** Who passed the check, and for a unit rule the units they may reach. */
export interface Caller {
  principal?: Principal;
  scope?: UnitScope;
  scopes?: Scopes;
}

const ruleAllows = (rule: Rule, principal: Principal): boolean =>
  typeof rule === 'string'
    ? principal.permissions.includes(rule)
    : scopeOf(principal, rule) !== undefined;

/** Whether a signed-in person may call a route with this access. */
export function allows(access: Access, principal: Principal): boolean {
  if (access === 'public' || access === 'signed-in') {
    return true;
  }
  if (typeof access !== 'string' && 'anyOf' in access) {
    return access.anyOf.some((rule) => ruleAllows(rule, principal));
  }
  return ruleAllows(access, principal);
}

function scopesOf(principal: Principal, { anyOf: rules }: AnyOf): Scopes {
  const scopes: Scopes = {};
  for (const rule of rules) {
    const scope = typeof rule === 'string' ? undefined : scopeOf(principal, rule);
    if (scope) {
      scopes[(rule as UnitAccess).permission] = scope;
    }
  }
  return scopes;
}

/** What a caller who passed the check is handed besides who they are. */
export function reachOf(access: Exclude<Access, 'public'>, principal: Principal): Caller {
  if (typeof access === 'string') {
    return { principal };
  }
  return 'anyOf' in access
    ? { principal, scopes: scopesOf(principal, access) }
    : { principal, scope: scopeOf(principal, access) };
}

/** Signs the caller in and checks the rule. `refused` runs before the 403 is thrown. */
export async function whoMayCall(
  access: Access,
  req: Request,
  res: Response,
  authenticate: Authenticate,
  refused: () => void,
): Promise<Caller> {
  if (access === 'public') {
    return {};
  }
  const principal = await authenticate(req);
  res.locals.userId = principal.id;
  if (!allows(access, principal)) {
    refused();
    throw new ApiError('forbidden', 'You are not allowed to do this');
  }
  return reachOf(access, principal);
}
