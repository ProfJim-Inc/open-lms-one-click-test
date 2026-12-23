// @vitest-environment node
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { VIDEO_PART_BYTES } from '@open-lms/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { streamToken } from '../../_auth/stream-token';
import { forwardPart } from '../video-parts';

vi.mock('../../_auth/stream-token', () => ({ streamToken: vi.fn() }));

const PART = { uploadId: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11', partNumber: '2' };
const CHUNK = 64 * 1024;
let server: Server | undefined;

interface Seen {
  method?: string;
  url?: string;
  headers: IncomingHttpHeaders;
  bytes: number;
  /** How much of the body the browser had sent when the API saw its first bytes. */
  givenAtFirstByte: number;
  closedEarly: boolean;
}

/** A real server in the API's place, so what goes over the wire is what is checked. */
async function api(given: () => number, status = 200, body: unknown = null) {
  const seen: Seen = { headers: {}, bytes: 0, givenAtFirstByte: -1, closedEarly: false };
  server = createServer((req, res) => {
    Object.assign(seen, { method: req.method, url: req.url, headers: req.headers });
    req.on('data', (chunk: Buffer) => {
      seen.givenAtFirstByte = seen.bytes === 0 ? given() : seen.givenAtFirstByte;
      seen.bytes += chunk.length;
    });
    req.on('aborted', () => (seen.closedEarly = true));
    req.on('end', () => {
      res.writeHead(status, { 'content-type': 'application/json', 'x-request-id': 'req-1' });
      res.end(JSON.stringify(body ?? { partNumber: 2, byteSize: seen.bytes }));
    });
  });
  await new Promise<void>((ready) => server?.listen(0, '127.0.0.1', ready));
  const { port } = server.address() as AddressInfo;
  return { seen, context: { token: 'abc.def', baseUrl: `http://127.0.0.1:${port}` } };
}

/** A browser's request whose body is made only as it is asked for. */
function partOf(bytes: number, headers: Record<string, string> = {}, signal?: AbortSignal) {
  let given = 0;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      await new Promise((later) => setImmediate(later));
      const size = Math.min(CHUNK, bytes - given);
      given += size;
      controller.enqueue(new Uint8Array(size));
      if (given === bytes) {
        controller.close();
      }
    },
  });
  const init = { method: 'PUT', body, duplex: 'half', signal };
  const request = new Request('http://lms.test/x', {
    ...init,
    headers: { 'content-length': String(bytes), ...headers },
  } as RequestInit);
  return { request, given: () => given };
}

afterEach(() => {
  server?.closeAllConnections();
  server?.close();
  server = undefined;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('passing a part on to the API', () => {
  it('sends every byte with its exact length, not in chunks of unknown size', async () => {
    const part = partOf(VIDEO_PART_BYTES);
    const { seen, context } = await api(part.given);
    const result = await forwardPart(part.request, PART, context);
    expect(result).toEqual({ ok: true, data: { partNumber: 2, byteSize: VIDEO_PART_BYTES } });
    expect(seen.bytes).toBe(VIDEO_PART_BYTES);
    expect(seen.headers['content-length']).toBe(String(VIDEO_PART_BYTES));
    expect(seen.headers['transfer-encoding']).toBeUndefined();
    expect([seen.method, seen.url]).toEqual(['PUT', `/video-uploads/${PART.uploadId}/parts/2`]);
    expect(seen.headers.authorization).toBe('Bearer abc.def');
  });

  it('starts sending long before the browser has given it all', async () => {
    const part = partOf(VIDEO_PART_BYTES);
    const { seen, context } = await api(part.given);
    await forwardPart(part.request, PART, context);
    expect(seen.givenAtFirstByte).toBeGreaterThan(0);
    expect(seen.givenAtFirstByte).toBeLessThan(VIDEO_PART_BYTES / 2);
  });

  it('ends the call to the API when the browser goes away', async () => {
    const leaving = new AbortController();
    const part = partOf(VIDEO_PART_BYTES, {}, leaving.signal);
    const { seen, context } = await api(() => {
      leaving.abort();
      return part.given();
    });
    expect(await forwardPart(part.request, PART, context)).toMatchObject({ ok: false });
    await vi.waitFor(() => expect(seen.closedEarly).toBe(true));
  });

  it('says why the API refused, by code only', async () => {
    const part = partOf(CHUNK);
    const error = { code: 'unsupported_video', message: 'SECRET', requestId: 'req-7' };
    const { context } = await api(part.given, 415, { error });
    expect(await forwardPart(part.request, PART, context)).toEqual({
      ok: false,
      failure: { code: 'unsupported_video', status: 415, requestId: 'req-7' },
    });
  });

  it('says a part is too large when a proxy in front of the API says so in its own words', async () => {
    const part = partOf(CHUNK);
    const { context } = await api(part.given, 413, '<h1>Request Entity Too Large</h1>');
    expect(await forwardPart(part.request, PART, context)).toEqual({
      ok: false,
      failure: { code: 'payload_too_large', status: 413, requestId: null },
    });
  });

  it('says the API cannot be reached when nothing answers', async () => {
    const context = { token: 'abc.def', baseUrl: 'http://127.0.0.1:1' };
    const result = await forwardPart(partOf(CHUNK).request, PART, context);
    expect(result).toMatchObject({ ok: false, failure: { code: 'unreachable' } });
  });
});

describe('a part that is refused here, without calling the API', () => {
  const never = vi.fn<typeof fetch>();
  const context = { token: 'abc.def', baseUrl: 'http://api.test', fetch: never };

  it.each([
    ['no length', { 'content-length': '' }, PART],
    ['a length over one part', { 'content-length': String(VIDEO_PART_BYTES + 1) }, PART],
    ['a length that is not a number', { 'content-length': '12x' }, PART],
    ['an upload id that is not one', {}, { ...PART, uploadId: '../me' }],
    ['a part number that is not one', {}, { ...PART, partNumber: '0' }],
  ])('%s', async (_name, headers, params) => {
    const result = await forwardPart(partOf(CHUNK, headers).request, params, context);
    expect(result).toMatchObject({ ok: false, failure: { code: 'validation_failed' } });
    expect(never).not.toHaveBeenCalled();
  });

  it('nobody signed in', async () => {
    const result = await forwardPart(partOf(CHUNK).request, PART, { ...context, token: null });
    expect(result).toMatchObject({ ok: false, failure: { code: 'unauthenticated' } });
    expect(never).not.toHaveBeenCalled();
  });
});

describe('the token of a part, which the sign-in proxy does not renew', () => {
  it('sends the one it was given, renewed or not', async () => {
    const part = partOf(CHUNK);
    const { seen, context } = await api(part.given);
    vi.stubEnv('API_BASE_URL', context.baseUrl);
    vi.mocked(streamToken).mockResolvedValue({ kind: 'token', token: 'new.token' });
    expect(await forwardPart(part.request, PART)).toMatchObject({ ok: true });
    expect(seen.headers.authorization).toBe('Bearer new.token');
  });

  it.each([
    ['signed_out', 'unauthenticated', 401],
    ['auth_unavailable', 'auth_unavailable', 503],
  ] as const)('%s becomes %s and sends nothing', async (kind, code, status) => {
    const part = partOf(CHUNK);
    const { seen, context } = await api(part.given);
    vi.stubEnv('API_BASE_URL', context.baseUrl);
    vi.mocked(streamToken).mockResolvedValue({ kind });
    expect(await forwardPart(part.request, PART)).toEqual({
      ok: false,
      failure: { code, status, requestId: null },
    });
    expect(seen.method).toBeUndefined();
  });
});
