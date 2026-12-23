import 'server-only';
import {
  INVITE_PASSWORD_PATHS,
  InviteOpenParams,
  InvitePasswordResponse,
  type InviteAccount,
} from '@open-lms/contracts';
import { z } from 'zod';
import { apiBaseUrl } from '../_auth/session';
import { wasAccepted } from './invite-accepted';
import type { OpenInviteContext } from './open-invite';

export type PasswordAnswer =
  | { kind: 'set' }
  /** The sign-in server's rules refused it. `message` is the API's own line for the field. */
  | { kind: 'refused'; message: string | null }
  /** The link stopped working meanwhile. As when it is opened, the API does not say why. */
  | { kind: 'link_gone' }
  /** The person came in through the link meanwhile, so it no longer takes a password. */
  | { kind: 'joined' }
  | { kind: 'has_password' }
  /** The link works, but no account is waiting for a password. */
  | { kind: 'no_account' }
  | { kind: 'wait' }
  /** No clear answer came. The password may or may not have been set. */
  | { kind: 'unavailable' };

// The sign-in server is asked in turn, so this takes longer than opening the link.
const TIMEOUT_MS = 15_000;
// One line under a field. Anything longer is not a message written for a person.
const MESSAGE_MAX = 300;
const HAS_PASSWORD: InviteAccount = 'ready';
const LINK_GONE = { kind: 'link_gone' } as const;
const UNAVAILABLE = { kind: 'unavailable' } as const;

const Detail = z.object({ path: z.string(), message: z.string() });
type Detail = z.infer<typeof Detail>;
const Refusal = z.object({
  error: z.object({ code: z.string(), details: z.array(Detail).optional().catch(undefined) }),
});

const detailAt = (details: readonly Detail[], path: string): Detail | undefined =>
  details.find((detail) => detail.path === path);

function refusedPassword({ message }: Detail): PasswordAnswer {
  const line = message.trim();
  const fits = line.length > 0 && line.length <= MESSAGE_MAX;
  return { kind: 'refused', message: fits ? line : null };
}

/** What a refusal means, by the API's own code. `undefined` for one this build does not know. */
function meaningOf(code: string, details: readonly Detail[]): PasswordAnswer | undefined {
  const password = detailAt(details, INVITE_PASSWORD_PATHS.password);
  const account = detailAt(details, INVITE_PASSWORD_PATHS.account);
  switch (code) {
    case 'not_found':
      return LINK_GONE;
    case 'validation_failed':
      // With nothing wrong in the password, it is the link that could not be read.
      return password ? refusedPassword(password) : LINK_GONE;
    case 'conflict':
      return { kind: account?.message === HAS_PASSWORD ? 'has_password' : 'no_account' };
    case 'too_many_requests':
      return { kind: 'wait' };
    default:
      return undefined;
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function answerOf(response: Response): Promise<PasswordAnswer> {
  const json = await readJson(response);
  if (response.ok) {
    return InvitePasswordResponse.safeParse(json).success ? { kind: 'set' } : UNAVAILABLE;
  }
  if (wasAccepted({ status: response.status, body: json })) {
    return { kind: 'joined' };
  }
  const refusal = Refusal.safeParse(json);
  const meaning = refusal.success
    ? meaningOf(refusal.data.error.code, refusal.data.error.details ?? [])
    : undefined;
  // The address holds the link and the body the password, so only the status is logged.
  if (!meaning) {
    console.error(`API answered ${response.status} to a first password.`);
  }
  return meaning ?? UNAVAILABLE;
}

/**
 * Sets the first password of the account an invite made. Like opening the link, this is asked
 * without a token: nobody is signed in yet. Neither the link nor the password is ever logged.
 */
export async function sendInvitePassword(
  token: string,
  password: string,
  context: OpenInviteContext = { baseUrl: apiBaseUrl() },
): Promise<PasswordAnswer> {
  const params = InviteOpenParams.safeParse({ token });
  if (!params.success) {
    return LINK_GONE;
  }
  const { baseUrl, fetch: send = fetch } = context;
  if (baseUrl === null) {
    console.error('API_BASE_URL is not set, so the web app cannot reach the API.');
    return UNAVAILABLE;
  }
  try {
    const path = `/invites/open/${encodeURIComponent(params.data.token)}/password`;
    const response = await send(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return await answerOf(response);
  } catch {
    return UNAVAILABLE;
  }
}
