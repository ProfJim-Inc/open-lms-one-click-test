import { exportJWK, generateKeyPair, type FlattenedJWSInput } from 'jose';
import { describe, expect, it } from 'vitest';
import { type Fetch } from '../tool-fetch.js';
import { toolKeys } from '../tool-keys.js';

const header = { alg: 'RS256', kid: 'k1' };
const TOKEN: FlattenedJWSInput = { payload: '', signature: '' };
const remoteTool = {
  id: crypto.randomUUID(),
  jwksUrl: 'https://tool.example.test/jwks',
  publicJwk: null,
};

async function keySet() {
  const { publicKey } = await generateKeyPair('RS256', { extractable: true });
  return { keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] };
}

const serving =
  (answer: () => Response, seen: RequestInit[] = []): Fetch =>
  (_url, init) => {
    seen.push(init ?? {});
    return Promise.resolve(answer());
  };

describe('a tool’s key set', () => {
  it('is fetched without following redirects, and finds the key by kid', async () => {
    const body = JSON.stringify(await keySet());
    const seen: RequestInit[] = [];
    const keys = toolKeys(serving(() => new Response(body, { status: 200 }), seen))(remoteTool);
    await expect(keys(header, TOKEN)).resolves.toBeDefined();
    expect(seen[0].redirect).toBe('manual');
  });

  it('is refused when larger than a key set needs to be', async () => {
    const huge = JSON.stringify({ keys: [], padding: 'x'.repeat(70 * 1024) });
    const keys = toolKeys(serving(() => new Response(huge, { status: 200 })))(remoteTool);
    await expect(keys(header, TOKEN)).rejects.toThrow('too large');
  });

  it('is refused when the address answers anything but 200', async () => {
    const moved = () =>
      new Response(null, { status: 302, headers: { Location: 'https://x.test/' } });
    const keys = toolKeys(serving(moved))(remoteTool);
    await expect(keys(header, TOKEN)).rejects.toThrow('200 OK');
  });

  it('lets go of an answer it does not read', async () => {
    let cancelled = false;
    const body = new ReadableStream({ cancel: () => void (cancelled = true) });
    const keys = toolKeys(serving(() => new Response(body, { status: 500 })))(remoteTool);
    await expect(keys(header, TOKEN)).rejects.toThrow('200 OK');
    expect(cancelled).toBe(true);
  });

  it('is fetched afresh when the tool’s address changes', async () => {
    const body = JSON.stringify(await keySet());
    const seen: RequestInit[] = [];
    const resolve = toolKeys(serving(() => new Response(body, { status: 200 }), seen));
    await resolve(remoteTool)(header, TOKEN);
    await resolve({ ...remoteTool, jwksUrl: 'https://tool.example.test/new' })(header, TOKEN);
    expect(seen).toHaveLength(2);
  });
});
