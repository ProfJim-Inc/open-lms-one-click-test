import { sameDigest, sha256Hex } from './crypto.js';
import { type Cmi5FetchGrant } from './fetch.js';

const BASIC = /^basic +([A-Za-z0-9+/]+={0,2})$/i;
const PART = /^[\w-]+$/;

export type Cmi5AuthorizationRefusal =
  | 'missing'
  | 'malformed'
  | 'unknown-grant'
  | 'not-fetched'
  | 'wrong-secret'
  | 'expired'
  | 'session-closed';

export type Cmi5Authorization =
  | { ok: true; grant: Cmi5FetchGrant }
  | {
      ok: false;
      status: 401;
      reason: Cmi5AuthorizationRefusal;
      headers: Record<string, string>;
    };

export interface AuthorizeCmi5RequestOptions {
  /** The request's Authorization header. */
  authorization: string | undefined;
  now: number;
  /** From cmi5SessionOpen: false once the session has ended, whose token must then stop working. */
  sessionOpen: boolean;
}

function credentials(
  authorization: string | undefined,
): { id: string; secret: string } | undefined {
  const encoded = BASIC.exec(authorization?.trim() ?? '')?.[1];
  if (encoded === undefined) {
    return undefined;
  }
  let decoded: string;
  try {
    decoded = atob(encoded);
  } catch {
    return undefined;
  }
  const colon = decoded.indexOf(':');
  const id = decoded.slice(0, colon);
  const secret = decoded.slice(colon + 1);
  return colon > 0 && PART.test(id) && PART.test(secret) ? { id, secret } : undefined;
}

/** The grant id in a Basic header, to look the grant up by, or undefined when there is none. */
export function cmi5AuthorizationGrantId(authorization: string | undefined): string | undefined {
  return credentials(authorization)?.id;
}

function refused(reason: Cmi5AuthorizationRefusal): Cmi5Authorization {
  return { ok: false, status: 401, reason, headers: { 'WWW-Authenticate': 'Basic realm="cmi5"' } };
}

async function refusal(
  grant: Cmi5FetchGrant | undefined,
  parsed: { id: string; secret: string },
  now: number,
): Promise<Cmi5AuthorizationRefusal | undefined> {
  if (grant?.id !== parsed.id) {
    return 'unknown-grant';
  }
  if (grant.tokenDigest === null || grant.tokenExpiresAt === null) {
    return 'not-fetched';
  }
  // The secret is checked before the expiry, so an unauthenticated caller learns nothing more.
  if (!sameDigest(await sha256Hex(parsed.secret), grant.tokenDigest)) {
    return 'wrong-secret';
  }
  return now > Date.parse(grant.tokenExpiresAt) ? 'expired' : undefined;
}

/**
 * Checks the token an AU sends with each xAPI request (8.2.1): Basic authentication, the token's
 * secret matching the stored digest, and the token still within its lifetime and its session.
 */
export async function authorizeCmi5Request(
  grant: Cmi5FetchGrant | undefined,
  { authorization, now, sessionOpen }: AuthorizeCmi5RequestOptions,
): Promise<Cmi5Authorization> {
  if (authorization === undefined || authorization.trim() === '') {
    return refused('missing');
  }
  const parsed = credentials(authorization);
  if (parsed === undefined) {
    return refused('malformed');
  }
  const reason = await refusal(grant, parsed, now);
  if (reason !== undefined) {
    return refused(reason);
  }
  return sessionOpen && grant !== undefined ? { ok: true, grant } : refused('session-closed');
}
