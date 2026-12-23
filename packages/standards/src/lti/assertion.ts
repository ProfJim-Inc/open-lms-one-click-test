import { decodeJwt, errors, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import { ASSERTION_ALGORITHMS } from './vocabulary.js';

/** Tools' clocks drift; a minute either way is accepted, as most platforms do. */
export const CLOCK_SKEW_SECONDS = 60;
/** An assertion is made for one token request, so it needs no long life. */
export const MAX_ASSERTION_LIFETIME_SECONDS = 300;
const MAX_JTI = 255;

export interface AssertionCheck {
  clientId: string;
  /** The platform's token address: the only audience accepted. */
  tokenUrl: string;
  /**
   * The tool's keys. A key set matches the header's algorithm to the key's type, so an
   * assertion naming another algorithm is refused instead of failing inside the check.
   */
  keys: JWTVerifyGetKey;
  now: Date;
}

export type AssertionRefusal =
  | 'malformed'
  | 'bad_algorithm'
  | 'bad_signature'
  | 'unknown_key'
  | 'unfit_key'
  | 'expired'
  | 'bad_claims'
  | 'issued_in_future'
  | 'lifetime_too_long';

/**
 * `jti` and `expiresAt` are for the caller's replay record, which this function cannot keep.
 * `expiresAt` already includes the clock skew: from then on the assertion is refused as expired,
 * so the record is needed until then and no longer.
 */
export type AssertionResult =
  { ok: true; jti: string; expiresAt: Date } | { ok: false; reason: AssertionRefusal };

/** The client id an assertion claims to be from, read without checking it. */
export function claimedClientId(assertion: string): string | undefined {
  try {
    const { iss } = decodeJwt(assertion);
    return typeof iss === 'string' && iss !== '' ? iss : undefined;
  } catch {
    return undefined;
  }
}

// Each fault jose raises about the token itself; anything else (a key set that cannot be
// fetched) is not the tool's mistake and is passed on.
const FAULTS: [new (...args: never[]) => Error, AssertionRefusal][] = [
  [errors.JOSEAlgNotAllowed, 'bad_algorithm'],
  [errors.JWSSignatureVerificationFailed, 'bad_signature'],
  [errors.JWKSNoMatchingKey, 'unknown_key'],
  [errors.JWKSMultipleMatchingKeys, 'unknown_key'],
  [errors.JWTExpired, 'expired'],
  [errors.JWTClaimValidationFailed, 'bad_claims'],
  [errors.JWSInvalid, 'malformed'],
  [errors.JWTInvalid, 'malformed'],
  [errors.JOSENotSupported, 'bad_algorithm'],
];

function refusalOf(err: unknown): AssertionRefusal {
  const fault = FAULTS.find(([type]) => err instanceof type);
  if (!fault) {
    throw err;
  }
  return fault[1];
}

function timingRefusal(payload: JWTPayload, now: Date): AssertionRefusal | undefined {
  const { iat, exp } = payload as { iat: number; exp: number };
  if (iat > now.getTime() / 1000 + CLOCK_SKEW_SECONDS) {
    return 'issued_in_future';
  }
  return exp - iat > MAX_ASSERTION_LIFETIME_SECONDS ? 'lifetime_too_long' : undefined;
}

/** Checks a client assertion (RFC 7523, LTI Security Framework 4.1) made by the tool's key. */
export async function verifyClientAssertion(
  assertion: string,
  check: AssertionCheck,
): Promise<AssertionResult> {
  let payload: JWTPayload;
  let keyFound = false;
  const keys: JWTVerifyGetKey = async (header, token) => {
    const key = await check.keys(header, token);
    keyFound = true;
    return key;
  };
  try {
    ({ payload } = await jwtVerify(assertion, keys, {
      algorithms: [...ASSERTION_ALGORITHMS],
      issuer: check.clientId,
      subject: check.clientId,
      audience: check.tokenUrl,
      requiredClaims: ['exp', 'iat', 'jti'],
      clockTolerance: CLOCK_SKEW_SECONDS,
      currentDate: check.now,
    }));
  } catch (err) {
    // jose raises a plain TypeError for a key it will not use, such as a short RSA one. Before a
    // key is found, a TypeError is a failed fetch instead.
    if (keyFound && err instanceof TypeError) {
      return { ok: false, reason: 'unfit_key' };
    }
    return { ok: false, reason: refusalOf(err) };
  }
  const { jti } = payload;
  if (typeof jti !== 'string' || jti === '' || jti.length > MAX_JTI || jti.includes('\0')) {
    return { ok: false, reason: 'bad_claims' };
  }
  const late = timingRefusal(payload, check.now);
  if (late) {
    return { ok: false, reason: late };
  }
  const lastAccepted = (payload.exp as number) + CLOCK_SKEW_SECONDS;
  return { ok: true, jti, expiresAt: new Date(lastAccepted * 1000) };
}
