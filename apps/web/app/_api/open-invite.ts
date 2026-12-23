import 'server-only';
import { InviteOpenParams, InviteOpenResponse } from '@open-lms/contracts';
import { z } from 'zod';
import { apiBaseUrl } from '../_auth/session';
import { wasAccepted } from './invite-accepted';

export type OpenedInvite =
  | { kind: 'open'; invite: InviteOpenResponse }
  /** The person already came in through this link. The API says nothing more about them. */
  | { kind: 'joined' }
  /** Expired, cancelled or never made: the API does not say which, and neither do we. */
  | { kind: 'invalid' }
  /** No clear answer came, so nothing is known about the link. */
  | { kind: 'unavailable' };

export interface OpenInviteContext {
  baseUrl: string | null;
  fetch?: typeof fetch;
}

const TIMEOUT_MS = 8000;
const INVALID = { kind: 'invalid' } as const;
const JOINED = { kind: 'joined' } as const;
const UNAVAILABLE = { kind: 'unavailable' } as const;
// The API's own "no such link" and "not a link": a proxy's 404 page has neither code.
const REFUSALS: Readonly<Record<number, string>> = { 404: 'not_found', 400: 'validation_failed' };
const Refusal = z.object({ error: z.object({ code: z.string() }) });

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function resultOf(response: Response): Promise<OpenedInvite> {
  const json = await readJson(response);
  if (response.ok) {
    const invite = InviteOpenResponse.safeParse(json);
    return invite.success ? { kind: 'open', invite: invite.data } : UNAVAILABLE;
  }
  if (wasAccepted({ status: response.status, body: json })) {
    return JOINED;
  }
  const refusal = Refusal.safeParse(json);
  const refused = refusal.success && REFUSALS[response.status] === refusal.data.error.code;
  // The address holds the link, so only the status is logged.
  if (!refused) {
    console.error(`API answered ${response.status} to an invite link.`);
  }
  return refused ? INVALID : UNAVAILABLE;
}

/**
 * What the page behind an invite link shows. Nobody is signed in yet, so this is the one call
 * the web server makes without a token. The link itself is never logged.
 */
export async function openInvite(
  token: string,
  context: OpenInviteContext = { baseUrl: apiBaseUrl() },
): Promise<OpenedInvite> {
  const params = InviteOpenParams.safeParse({ token });
  if (!params.success) {
    return INVALID;
  }
  const { baseUrl, fetch: send = fetch } = context;
  if (baseUrl === null) {
    console.error('API_BASE_URL is not set, so the web app cannot reach the API.');
    return UNAVAILABLE;
  }
  try {
    const path = `/invites/open/${encodeURIComponent(params.data.token)}`;
    const response = await send(`${baseUrl}${path}`, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return await resultOf(response);
  } catch {
    return UNAVAILABLE;
  }
}
