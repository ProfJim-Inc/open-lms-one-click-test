// @vitest-environment node
import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theModules } from '../../../test/modules';
import { streamToken } from '../../_auth/stream-token';
import { MAX_PACKAGE_BYTES } from '../package-kind';
import { forwardItemPackage, forwardPackage } from '../packages';

vi.mock('../../_auth/stream-token', () => ({ streamToken: vi.fn() }));

const COURSE = '22222222-2222-4222-8222-222222222201';
const TO = { courseId: COURSE, kind: 'scorm' };
const CHUNK = 64 * 1024;
const LARGE = 8 * 1024 * 1024;
const ADDED = {
  id: '77777777-7777-4777-8777-777777777701',
  courseId: COURSE,
  version: 1,
  scormVersion: '2004',
  title: 'Price objections',
  fileCount: 12,
  totalBytes: 3_000_000,
  warnings: ['missing-title'],
  createdAt: '2026-12-22T10:00:00.000Z',
};
let server: Server | undefined;

interface Seen {
  method?: string;
  url?: string;
  headers: IncomingHttpHeaders;
  bytes: number;
  givenAtFirstByte: number;
  closedEarly: boolean;
}

function answer(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'x-request-id': 'req-1' });
  res.end(JSON.stringify(body));
}

/** A real server in the API's place. `early` answers before the body has come. */
async function api(given: () => number, status: number, body: unknown, early = false) {
  const seen: Seen = { headers: {}, bytes: 0, givenAtFirstByte: -1, closedEarly: false };
  const count = (chunk: Buffer) => {
    seen.givenAtFirstByte = seen.bytes === 0 ? given() : seen.givenAtFirstByte;
    seen.bytes += chunk.length;
  };
  const take = (req: IncomingMessage, res: ServerResponse) => {
    Object.assign(seen, { method: req.method, url: req.url, headers: req.headers });
    req.on('aborted', () => (seen.closedEarly = true));
    req.on('error', () => undefined);
    if (early) {
      answer(res, status, body);
      return;
    }
    req.on('data', count);
    req.on('end', () => answer(res, status, body));
  };
  server = createServer(take);
  await new Promise<void>((ready) => server?.listen(0, '127.0.0.1', ready));
  const { port } = server.address() as AddressInfo;
  return { seen, context: { token: 'abc.def', baseUrl: `http://127.0.0.1:${port}` } };
}

/** A browser's request whose body is made only as it is asked for. */
function upload(bytes: number, headers: Record<string, string> = {}, signal?: AbortSignal) {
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
  const init = {
    method: 'PUT',
    body,
    duplex: 'half',
    signal,
    headers: { 'content-length': String(bytes), ...headers },
  };
  return { request: new Request('http://lms.test/x', init as RequestInit), given: () => given };
}

afterEach(() => {
  server?.closeAllConnections();
  server?.close();
  server = undefined;
});

describe('passing a package on to the API', () => {
  it('sends every byte to the address of its kind, and gives what was added', async () => {
    const zip = upload(LARGE);
    const { seen, context } = await api(zip.given, 201, ADDED);
    expect(await forwardPackage(zip.request, TO, context)).toEqual({ ok: true, data: ADDED });
    expect(seen.bytes).toBe(LARGE);
    expect([seen.method, seen.url]).toEqual(['PUT', `/courses/${COURSE}/scorm-package`]);
    expect(seen.headers).toMatchObject({
      authorization: 'Bearer abc.def',
      'content-type': 'application/zip',
      'content-length': String(LARGE),
    });
    expect(seen.headers['transfer-encoding']).toBeUndefined();
  });

  it('starts sending long before the browser has given it all', async () => {
    const zip = upload(LARGE);
    const { seen, context } = await api(zip.given, 201, ADDED);
    await forwardPackage(zip.request, TO, context);
    expect(seen.givenAtFirstByte).toBeGreaterThan(0);
    expect(seen.givenAtFirstByte).toBeLessThan(LARGE / 2);
  });

  it('sends a cmi5 package to its own address and reads its own shape', async () => {
    const zip = upload(CHUNK);
    const { scormVersion: _none, ...added } = ADDED;
    const { seen, context } = await api(zip.given, 201, added);
    const result = await forwardPackage(zip.request, { ...TO, kind: 'cmi5' }, context);
    expect(result).toEqual({ ok: true, data: added });
    expect(seen.url).toBe(`/courses/${COURSE}/cmi5-package`);
  });

  it('gives the codes of a refusal, and none of its text', async () => {
    const zip = upload(CHUNK);
    const details = [{ path: 'no_manifest', message: 'SECRET' }];
    const error = { code: 'package_refused', message: 'SECRET', requestId: 'req-7', details };
    const { context } = await api(zip.given, 422, { error });
    expect(await forwardPackage(zip.request, TO, context)).toEqual({
      ok: false,
      failure: {
        code: 'package_refused',
        status: 422,
        requestId: 'req-7',
        paths: ['no_manifest'],
      },
    });
  });

  it('hears a refusal before the last byte, and takes the rest so that the browser hears it', async () => {
    const zip = upload(LARGE);
    const error = { code: 'content_unavailable', message: 'off' };
    const { context } = await api(zip.given, 503, { error }, true);
    const result = await forwardPackage(zip.request, TO, context);
    expect(result).toMatchObject({ ok: false, failure: { code: 'content_unavailable' } });
    await vi.waitFor(() => expect(zip.given()).toBe(LARGE));
  });

  it('ends the call to the API when the browser goes away', async () => {
    const leaving = new AbortController();
    const zip = upload(LARGE, {}, leaving.signal);
    const leave = () => {
      leaving.abort();
      return zip.given();
    };
    const { seen, context } = await api(leave, 201, ADDED);
    expect(await forwardPackage(zip.request, TO, context)).toMatchObject({ ok: false });
    await vi.waitFor(() => expect(seen.closedEarly).toBe(true));
  });

  it('says the API cannot be reached when nothing answers', async () => {
    const context = { token: 'abc.def', baseUrl: 'http://127.0.0.1:1' };
    const result = await forwardPackage(upload(CHUNK).request, TO, context);
    expect(result).toMatchObject({ ok: false, failure: { code: 'unreachable' } });
  });
});

describe('a package that is refused here, without calling the API', () => {
  const context = { token: 'abc.def', baseUrl: 'http://127.0.0.1:1' };

  it.each([
    ['no length', { 'content-length': '' }, TO, 'validation_failed', 400],
    ['a length that is not a number', { 'content-length': '12x' }, TO, 'validation_failed', 400],
    [
      'a length over the limit',
      { 'content-length': String(MAX_PACKAGE_BYTES + 1) },
      TO,
      'payload_too_large',
      413,
    ],
    ['a course id that is not one', {}, { ...TO, courseId: '../me' }, 'validation_failed', 400],
    ['a kind that is not one', {}, { ...TO, kind: 'video' }, 'validation_failed', 400],
  ])('%s', async (_name, headers, to, code, status) => {
    const result = await forwardPackage(upload(CHUNK, headers).request, to, context);
    expect(result).toMatchObject({ ok: false, failure: { code, status } });
  });

  it('nobody signed in', async () => {
    const nobody = { ...context, token: null };
    const result = await forwardPackage(upload(CHUNK).request, TO, nobody);
    expect(result).toMatchObject({ ok: false, failure: { code: 'unauthenticated', status: 401 } });
  });

  it.each([
    ['signed_out', 'unauthenticated', 401],
    ['auth_unavailable', 'auth_unavailable', 503],
  ] as const)('a session that is %s', async (kind, code, status) => {
    vi.mocked(streamToken).mockResolvedValue({ kind });
    const result = await forwardPackage(upload(CHUNK).request, TO);
    expect(result).toMatchObject({ ok: false, failure: { code, status } });
  });
});

describe('passing a package on to a place in a course', () => {
  const MODULE = '55555555-5555-4555-8555-000000000001';
  const ITEM = '66666666-6666-4666-8666-000000000001';
  const answered = { itemId: ITEM, package: ADDED, course: theModules({ courseId: COURSE }) };

  it.each([
    ['a new item of a module', { moduleId: MODULE }, 'POST', `modules/${MODULE}`],
    ['a new version for an item', { itemId: ITEM }, 'PUT', `items/${ITEM}`],
  ] as const)('sends %s', async (_name, place, method, path) => {
    const zip = upload(CHUNK);
    const { seen, context } = await api(zip.given, 201, answered);
    const result = await forwardItemPackage(zip.request, { ...TO, ...place }, context);
    expect(result).toEqual({ ok: true, data: answered });
    expect([seen.method, seen.url]).toEqual([method, `/courses/${COURSE}/${path}/scorm-package`]);
    expect(seen.bytes).toBe(CHUNK);
  });

  it.each([{ moduleId: '../me' }, { itemId: 'x' }])('refuses %j here', async (place) => {
    const context = { token: 'abc.def', baseUrl: 'http://127.0.0.1:1' };
    const result = await forwardItemPackage(upload(CHUNK).request, { ...TO, ...place }, context);
    expect(result).toMatchObject({ ok: false, failure: { code: 'validation_failed' } });
  });
});
