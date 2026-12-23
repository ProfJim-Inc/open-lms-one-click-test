import { type LtiToolCheck } from '@open-lms/contracts';
import { type LtiToolRow } from '@open-lms/db';
import { lti } from '@open-lms/standards';
import { AddressNotAllowed } from './tool-address.js';
import { type Fetch } from './tool-fetch.js';
import { cappedFetch, TIMEOUT_MS } from './tool-keys.js';

type Tool = Pick<LtiToolRow, 'loginUrl' | 'jwksUrl' | 'publicJwk'>;

const GONE = new Set([404, 410]);

const ask = (fetchFn: Fetch, url: string) =>
  fetchFn(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });

// No more than this is said: why a call failed would tell what else is on the network.
const whyNot = (error: unknown) =>
  error instanceof AddressNotAllowed ? 'not_allowed' : 'unreachable';

// Without a learner to sign in, a tool may well answer with an error. That it answers is the news.
async function checkLogin(url: string, fetchFn: Fetch): Promise<LtiToolCheck['login']> {
  try {
    const response = await ask(fetchFn, url);
    await response.body?.cancel();
    return GONE.has(response.status) ? 'not_found' : 'answers';
  } catch (error) {
    return whyNot(error);
  }
}

function keysIn(text: string): unknown[] {
  try {
    const { keys } = JSON.parse(text) as { keys?: unknown };
    return Array.isArray(keys) ? keys : [];
  } catch {
    return [];
  }
}

async function isUsable(key: unknown): Promise<boolean> {
  if ((key as { use?: unknown } | null)?.use === 'enc') {
    return false;
  }
  return (await lti.readToolPublicKey(JSON.stringify(key))).ok;
}

async function checkKeySet(url: string, fetchFn: Fetch): Promise<LtiToolCheck['key']> {
  try {
    const response = await ask(cappedFetch(fetchFn), url);
    if (response.status !== 200) {
      return 'no_usable_key';
    }
    const usable = await Promise.all(keysIn(await response.text()).map(isUsable));
    return usable.includes(true) ? 'usable' : 'no_usable_key';
  } catch (error) {
    return whyNot(error);
  }
}

/** Calls the two addresses the LMS needs from a tool. Only a launch proves the rest. */
export async function checkTool(tool: Tool, fetchFn: Fetch): Promise<LtiToolCheck> {
  const [login, key] = await Promise.all([
    checkLogin(tool.loginUrl, fetchFn),
    // A pasted key was read when it was saved.
    tool.jwksUrl === null ? ('pasted' as const) : checkKeySet(tool.jwksUrl, fetchFn),
  ]);
  return { login, key };
}
