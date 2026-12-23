import 'server-only';
import { randomUUID } from 'node:crypto';
import {
  PERMISSIONS,
  ROLES,
  UNIT_PERMISSIONS,
  type AdminNeedsCode,
  type Permission,
  type Role,
  type UnitPermission,
} from '@open-lms/contracts';
import { cache } from 'react';
import { z } from 'zod';
import { apiBaseUrl, getAccessToken, isRenewalPending } from '../_auth/session';
import { toSafeReference } from './reference';

/** The signed-in person, holding only the role and permission names this build knows. */
export interface Me {
  id: string;
  organisationId: string;
  email: string;
  displayName: string | null;
  roles: Role[];
  permissions: Permission[];
  /** Roles held over one unit and everything below it. Left out when there are none. */
  unitRoles?: UnitRoleHeld[];
  /** Set when an admin role is held but left out: this sign-in did not prove a one-time code. */
  adminNeedsCode?: AdminNeedsCode;
}

/** A role over one unit, with only the permissions this build knows a unit role can give. */
export interface UnitRoleHeld {
  orgUnitId: string;
  role: string;
  permissions: UnitPermission[];
}

export type MeResult =
  | { kind: 'ok'; me: Me }
  | { kind: 'signed_out' }
  | { kind: 'not_registered' }
  | { kind: 'email_not_verified' }
  | { kind: 'deactivated' }
  | { kind: 'forbidden' }
  | { kind: 'unavailable'; reason: 'auth' | 'network' }
  | { kind: 'error'; requestId: string | null }
  | { kind: 'not_configured'; reference: string };

export interface MeRequest {
  token: string | null;
  /** The sign-in could not be renewed just now, which is not the same as being signed out. */
  renewalPending?: boolean;
  baseUrl: string | null;
  fetch?: typeof fetch;
}

const TIMEOUT_MS = 8000;
const UNAUTHENTICATED = 401;
const FORBIDDEN = 403;
const UNAVAILABLE = 503;
const REQUEST_ID_HEADER = 'x-request-id';

// Wider than the contract on purpose: a role or permission added to the API later must not
// make an older web build fail. Names this build does not know are dropped below.
const MeBody = z.object({
  id: z.string(),
  organisationId: z.string(),
  email: z.string(),
  displayName: z.string().nullable(),
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
  unitRoles: z
    .array(z.object({ orgUnitId: z.string(), role: z.string(), permissions: z.array(z.string()) }))
    .optional(),
  adminNeedsCode: z.string().optional(),
});

const FailureBody = z.object({
  error: z.object({ code: z.string(), requestId: z.string().optional() }),
});

const REFUSALS: Readonly<Record<string, MeResult>> = {
  not_registered: { kind: 'not_registered' },
  email_not_verified: { kind: 'email_not_verified' },
  deactivated: { kind: 'deactivated' },
  forbidden: { kind: 'forbidden' },
};

const known = <T extends string>(all: readonly T[], given: readonly string[]): T[] =>
  all.filter((name) => given.includes(name));

function toMe(body: z.infer<typeof MeBody>): Me {
  const unitRoles = (body.unitRoles ?? []).map((held) => ({
    orgUnitId: held.orgUnitId,
    role: held.role,
    permissions: known(UNIT_PERMISSIONS, held.permissions),
  }));
  return {
    id: body.id,
    organisationId: body.organisationId,
    email: body.email,
    displayName: body.displayName,
    roles: known(ROLES, body.roles),
    permissions: known(PERMISSIONS, body.permissions),
    ...(unitRoles.length > 0 ? { unitRoles } : {}),
    ...(body.adminNeedsCode
      ? { adminNeedsCode: body.adminNeedsCode === 'school' ? 'school' : 'local' }
      : {}),
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function requestIdOf(
  response: Response,
  failure: z.infer<typeof FailureBody> | null,
): string | null {
  return toSafeReference(failure?.error.requestId ?? response.headers.get(REQUEST_ID_HEADER));
}

function refusalOf(status: number, code: string | undefined): MeResult | null {
  if (status === UNAUTHENTICATED) {
    return { kind: 'signed_out' };
  }
  if (status === FORBIDDEN) {
    return code !== undefined && Object.hasOwn(REFUSALS, code) ? (REFUSALS[code] ?? null) : null;
  }
  if (status === UNAVAILABLE && code === 'auth_unavailable') {
    return { kind: 'unavailable', reason: 'auth' };
  }
  return null;
}

function resultOf(response: Response, json: unknown): MeResult {
  if (response.ok) {
    const body = MeBody.safeParse(json);
    return body.success
      ? { kind: 'ok', me: toMe(body.data) }
      : { kind: 'error', requestId: requestIdOf(response, null) };
  }
  const parsed = FailureBody.safeParse(json);
  const failure = parsed.success ? parsed.data : null;
  return (
    refusalOf(response.status, failure?.error.code) ?? {
      kind: 'error',
      requestId: requestIdOf(response, failure),
    }
  );
}

/** Asks the API who is signed in and turns every answer, or none, into one of the shell's states. */
export async function fetchMe(request: MeRequest): Promise<MeResult> {
  const { token, renewalPending, baseUrl, fetch: send = fetch } = request;
  if (token === null) {
    return renewalPending ? { kind: 'unavailable', reason: 'auth' } : { kind: 'signed_out' };
  }
  if (baseUrl === null) {
    const reference = `config-${randomUUID().slice(0, 8)}`;
    console.error(
      `API_BASE_URL is not set, so the web app cannot reach the API (reference ${reference}).`,
    );
    return { kind: 'not_configured', reference };
  }
  let response: Response;
  let text: string;
  try {
    response = await send(`${baseUrl}/me`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // The body can still time out or break off after the headers have arrived.
    text = await response.text();
  } catch {
    return { kind: 'unavailable', reason: 'network' };
  }
  return resultOf(response, parseJson(text));
}

/** `/me` for the current request. React caches it, so the layout and the page share one call. */
export const loadMe = cache(async (): Promise<MeResult> =>
  fetchMe({
    token: await getAccessToken(),
    renewalPending: await isRenewalPending(),
    baseUrl: apiBaseUrl(),
  }),
);
