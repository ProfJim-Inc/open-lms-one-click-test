import { createRemoteJWKSet, customFetch, type JWTVerifyGetKey } from 'jose';
import { type LtiToolRow } from '@open-lms/db';
import { lti } from '@open-lms/standards';
import { type Fetch } from './tool-fetch.js';

// A key set is a few keys; anything bigger is a mistake or an attack on memory.
const MAX_JWKS_BYTES = 64 * 1024;
export const TIMEOUT_MS = 5000;
// A tool that rotates is fetched again at once for an unknown kid, but not more than this often.
const COOLDOWN_MS = 30_000;
const CACHE_MAX_AGE_MS = 10 * 60_000;

async function cappedBody(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size > MAX_JWKS_BYTES) {
      await reader?.cancel();
      throw new Error('the tool key set is too large');
    }
    chunks.push(part.value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** Reads no more of an answer than a key set needs to be. Who asks turns redirects off. */
export const cappedFetch =
  (fetchFn: Fetch): Fetch =>
  async (url, init) => {
    const response = await fetchFn(url, init);
    if (response.status !== 200) {
      // Nobody reads it, and an unread body keeps its connection.
      await response.body?.cancel();
      return response;
    }
    return new Response(await cappedBody(response), { status: 200 });
  };

export type ToolKeys = (tool: Pick<LtiToolRow, 'id' | 'jwksUrl' | 'publicJwk'>) => JWTVerifyGetKey;

/**
 * The keys a tool signs its assertions with: the one an admin pasted, or the tool's key set,
 * fetched when first needed and kept per tool and address, so a changed address starts afresh.
 */
export function toolKeys(fetchFn: Fetch): ToolKeys {
  const remote = new Map<string, JWTVerifyGetKey>();
  return (tool) => {
    if (tool.publicJwk) {
      return lti.pastedKeySet(tool.publicJwk as unknown as lti.ToolPublicJwk);
    }
    const url = tool.jwksUrl as string;
    const id = `${tool.id} ${url}`;
    let keys = remote.get(id);
    if (!keys) {
      for (const old of remote.keys()) {
        if (old.startsWith(`${tool.id} `)) {
          remote.delete(old);
        }
      }
      keys = createRemoteJWKSet(new URL(url), {
        timeoutDuration: TIMEOUT_MS,
        cooldownDuration: COOLDOWN_MS,
        cacheMaxAge: CACHE_MAX_AGE_MS,
        [customFetch]: cappedFetch(fetchFn),
      });
      remote.set(id, keys);
    }
    return keys;
  };
}
