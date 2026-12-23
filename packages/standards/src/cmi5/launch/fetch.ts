import { formatTimestamp } from '../../xapi/formats/timestamp.js';
import { type RandomSource, randomText, sameDigest, sha256Hex } from './crypto.js';
import { refuse } from './input.js';

const ID_BYTES = 16;
const SECRET_BYTES = 32;
const MILLISECONDS = 1000;
const FETCH_KEY = /^([\w-]+)\.([\w-]+)$/;

/**
 * What the LMS stores for one launch's fetch URL and the token it hands out (8.2). Plain JSON. It
 * holds digests, never the fetch key or the token. Every change returns `revision + 1`: store it only
 * if the stored revision is still the one read, or two parallel requests could both get a token.
 */
export interface Cmi5FetchGrant {
  id: string;
  sessionId: string;
  registration: string;
  activityId: string;
  issuedAt: string;
  fetchExpiresAt: string;
  fetchKeyDigest: string;
  tokenLifetimeSeconds: number;
  tokenDigest: string | null;
  tokenExpiresAt: string | null;
  redeemedAt: string | null;
  revision: number;
}

export interface IssueCmi5FetchGrantInput {
  sessionId: string;
  registration: string;
  activityId: string;
  /** Milliseconds since 1970. */
  now: number;
  /** How long the fetch URL can be used. */
  fetchLifetimeSeconds: number;
  /** The longest the token lasts; it also ends with the session (8.2.1). */
  /**
   * Make this longer than the longest session: the fetch URL works once, so an AU whose token runs
   * out cannot get another and can no longer send terminated. Ending the session ends the token.
   */
  tokenLifetimeSeconds: number;
  random?: RandomSource;
}

export type Cmi5FetchBody =
  { 'auth-token': string } | { 'error-code': '1' | '2' | '3'; 'error-text': string };

/** The HTTP answer to give the AU, and the grant to store when it changed. */
export interface Cmi5FetchAnswer {
  status: 200 | 405;
  headers: Record<string, string>;
  body: Cmi5FetchBody | null;
  grant?: Cmi5FetchGrant;
}

export interface RedeemCmi5FetchGrantOptions {
  method: string;
  /** The key from the fetch URL the AU called. */
  fetchKey: string;
  now: number;
  /** From cmi5SessionOpen: false once the session has ended. */
  sessionOpen: boolean;
  random?: RandomSource;
}

const JSON_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

function checkLifetime(seconds: number, what: string): void {
  if (!Number.isSafeInteger(seconds) || seconds <= 0) {
    refuse(`The ${what} lifetime must be a positive whole number of seconds.`);
  }
}

/** The grant id in a fetch key, to look the grant up by, or undefined when it is not a fetch key. */
export function cmi5FetchGrantId(fetchKey: string): string | undefined {
  return FETCH_KEY.exec(fetchKey)?.[1];
}

/** Starts the fetch grant of one launch. The fetch key goes into the fetch URL and nowhere else. */
export async function issueCmi5FetchGrant(
  input: IssueCmi5FetchGrantInput,
): Promise<{ grant: Cmi5FetchGrant; fetchKey: string }> {
  checkLifetime(input.fetchLifetimeSeconds, 'fetch');
  checkLifetime(input.tokenLifetimeSeconds, 'token');
  const id = randomText(ID_BYTES, input.random);
  const secret = randomText(SECRET_BYTES, input.random);
  const grant: Cmi5FetchGrant = {
    id,
    sessionId: input.sessionId,
    registration: input.registration,
    activityId: input.activityId,
    issuedAt: formatTimestamp(input.now),
    fetchExpiresAt: formatTimestamp(input.now + input.fetchLifetimeSeconds * MILLISECONDS),
    fetchKeyDigest: await sha256Hex(secret),
    tokenLifetimeSeconds: input.tokenLifetimeSeconds,
    tokenDigest: null,
    tokenExpiresAt: null,
    redeemedAt: null,
    revision: 0,
  };
  return { grant, fetchKey: `${id}.${secret}` };
}

function failure(code: '1' | '2', text: string): Cmi5FetchAnswer {
  return { status: 200, headers: JSON_HEADERS, body: { 'error-code': code, 'error-text': text } };
}

async function keyMatches(grant: Cmi5FetchGrant, fetchKey: string): Promise<boolean> {
  const parts = FETCH_KEY.exec(fetchKey);
  return (
    parts?.[1] === grant.id && sameDigest(await sha256Hex(parts[2] ?? ''), grant.fetchKeyDigest)
  );
}

/**
 * Answers a call to the fetch URL (8.2). Errors are 200 with an error-code, as 8.2.1 requires: 1 for
 * a used or expired URL, 2 for any other security problem (8.2.3.2).
 */
export async function redeemCmi5FetchGrant(
  grant: Cmi5FetchGrant | undefined,
  options: RedeemCmi5FetchGrantOptions,
): Promise<Cmi5FetchAnswer> {
  if (options.method.toUpperCase() !== 'POST') {
    return { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' }, body: null };
  }
  if (grant === undefined || !(await keyMatches(grant, options.fetchKey))) {
    return failure('2', 'The fetch URL is not valid.');
  }
  if (grant.redeemedAt !== null) {
    return failure('1', 'The authorization token has already been returned.');
  }
  if (options.now > Date.parse(grant.fetchExpiresAt) || !options.sessionOpen) {
    return failure('1', 'The fetch URL has expired.');
  }
  const secret = randomText(SECRET_BYTES, options.random);
  return {
    status: 200,
    headers: JSON_HEADERS,
    // The id and secret are base64url, so the token is a valid Basic credential (8.2.1, RFC 7617).
    body: { 'auth-token': btoa(`${grant.id}:${secret}`) },
    grant: {
      ...grant,
      tokenDigest: await sha256Hex(secret),
      tokenExpiresAt: formatTimestamp(options.now + grant.tokenLifetimeSeconds * MILLISECONDS),
      redeemedAt: formatTimestamp(options.now),
      revision: grant.revision + 1,
    },
  };
}
