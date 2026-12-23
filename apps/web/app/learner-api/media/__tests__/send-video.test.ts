import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendVideo } from '../send-video';

const SITE = 'https://lms.example.org';
const TOKEN = 'invented-address';
const VIDEO = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes' };

function ask(
  over: { method?: string; headers?: Record<string, string> } = {},
  signal?: AbortSignal,
) {
  return new Request(`${SITE}/learner-api/media/videos/${TOKEN}`, { ...over, signal });
}

function api(answer: Response | Error) {
  const send = vi.fn<typeof fetch>(async () => {
    if (answer instanceof Error) {
      throw answer;
    }
    return answer;
  });
  const sent = () => {
    const [url, init] = send.mock.calls[0] ?? [];
    return { url: String(url), init, headers: new Headers(init?.headers) };
  };
  return { source: { baseUrl: 'http://api.test', fetch: send }, send, sent };
}

const codeOf = async (response: Response) =>
  ((await response.json()) as { error: { code: string } }).error.code;

let server: Server | undefined;
afterEach(() => {
  server?.closeAllConnections();
  server?.close();
  server = undefined;
});

/** An API that is really there, for what only a real connection can show. */
async function realApi(answer: (req: IncomingMessage, res: ServerResponse) => void) {
  const started = createServer(answer);
  server = started;
  await new Promise<void>((ready) => started.listen(0, '127.0.0.1', ready));
  return { baseUrl: `http://127.0.0.1:${(started.address() as AddressInfo).port}` };
}

describe('a part of an uploaded video', () => {
  it('asks for the same range and passes the answer on as it is', async () => {
    const part = new Response('bytes', {
      status: 206,
      headers: { ...VIDEO, 'content-range': 'bytes 0-4/900', 'content-length': '5' },
    });
    const { source, sent } = api(part);
    const got = await sendVideo(ask({ headers: { range: 'bytes=0-4' } }), TOKEN, source);

    expect(sent().url).toBe(`http://api.test/media/videos/${TOKEN}`);
    expect(sent().headers.get('range')).toBe('bytes=0-4');
    expect(got.status).toBe(206);
    expect(Object.fromEntries(got.headers)).toMatchObject({
      'accept-ranges': 'bytes',
      'content-range': 'bytes 0-4/900',
      'content-length': '5',
      'content-type': 'video/mp4',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'cross-origin-resource-policy': 'same-origin',
    });
    expect(await got.text()).toBe('bytes');
  });

  it('answers a question about the file without sending any of it', async () => {
    const { source, sent } = api(
      new Response(null, { headers: { ...VIDEO, 'content-length': '900' } }),
    );
    const got = await sendVideo(ask({ method: 'HEAD' }), TOKEN, source);
    expect(sent().init?.method).toBe('HEAD');
    expect(got.status).toBe(200);
    expect(got.headers.get('content-length')).toBe('900');
    expect(got.body).toBeNull();
  });

  it('says so when the file has no such range', async () => {
    const { source } = api(
      new Response(null, { status: 416, headers: { 'content-range': 'bytes */900' } }),
    );
    const got = await sendVideo(ask({ headers: { range: 'bytes=5000-' } }), TOKEN, source);
    expect(got.status).toBe(416);
    expect(got.headers.get('content-range')).toBe('bytes */900');
  });

  it('sends the API neither the sign-in nor anything else the browser said', async () => {
    const { source, sent } = api(new Response('x', { headers: VIDEO }));
    const headers = {
      cookie: 'lms_access_token=invented',
      authorization: 'Bearer invented',
      'x-forwarded-for': '203.0.113.9',
      range: 'bytes=0-',
    };
    await sendVideo(ask({ headers }), TOKEN, source);
    expect([...sent().headers.keys()].sort()).toEqual(['accept-encoding', 'range']);
  });

  it('passes on no other header of the API', async () => {
    const headers = { ...VIDEO, 'set-cookie': 'a=b', server: 'thing', 'x-powered-by': 'thing' };
    const { source } = api(new Response('x', { headers }));
    const got = await sendVideo(ask(), TOKEN, source);
    expect(got.headers.has('set-cookie')).toBe(false);
    expect(got.headers.has('server')).toBe(false);
    expect(got.headers.has('x-powered-by')).toBe(false);
  });
});

describe('what is not a video', () => {
  it.each(['text/html', 'image/svg+xml', 'application/json', ''])(
    'is not let through: %s',
    async (type) => {
      const answer = new Response('<script>', { headers: { 'content-type': type } });
      const got = await sendVideo(ask(), TOKEN, api(answer).source);
      expect(got.status).toBe(502);
      expect(await got.text()).not.toContain('<script>');
    },
  );

  it.each(['../../me', '..%2Fme', 'a/b', 'a?b', '', 'x'.repeat(201)])(
    'an address that could be no token never reaches the API: %s',
    async (token) => {
      const { source, send } = api(new Response('x', { headers: VIDEO }));
      const got = await sendVideo(ask(), token, source);
      expect(got.status).toBe(403);
      expect(await codeOf(got)).toBe('playback_expired');
      expect(send).not.toHaveBeenCalled();
    },
  );
});

describe('a video that cannot be loaded', () => {
  const refusal = (status: number, code: string) =>
    Response.json({ error: { code, message: 'words of the API', requestId: 'req-1' } }, { status });

  it('says that the address no longer plays, in the code only', async () => {
    const got = await sendVideo(ask(), TOKEN, api(refusal(403, 'playback_expired')).source);
    expect(got.status).toBe(403);
    expect(await got.json()).toEqual({ error: { code: 'playback_expired', requestId: 'req-1' } });
  });

  it('says that the storage is away', async () => {
    const got = await sendVideo(ask(), TOKEN, api(refusal(503, 'storage_unavailable')).source);
    expect(got.status).toBe(502);
    expect(await codeOf(got)).toBe('storage_unavailable');
  });

  it('says that no answer came', async () => {
    const got = await sendVideo(ask(), TOKEN, api(new Error('ECONNREFUSED 10.0.0.4')).source);
    expect(got.status).toBe(504);
    expect(await got.text()).not.toContain('10.0.0.4');
  });

  it('says that the web app has no address for the API', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const got = await sendVideo(ask(), TOKEN, { baseUrl: null });
    expect(got.status).toBe(502);
    expect(said).toHaveBeenCalledOnce();
    said.mockRestore();
  });
});

describe('over a real connection', () => {
  it('hands out what has come so far, long before the end of the file', async () => {
    const source = await realApi((_req, res) => {
      res.writeHead(200, { ...VIDEO, 'content-length': '1000000' });
      res.write('first');
    });
    const got = await sendVideo(ask(), TOKEN, source);
    const first = await got.body?.getReader().read();
    expect(new TextDecoder().decode(first?.value)).toBe('first');
  });

  it('reads no more than the player takes', async () => {
    const chunk = Buffer.alloc(64 * 1024);
    const all = 200 * 1024 * 1024;
    let written = 0;
    const source = await realApi((_req, res) => {
      res.writeHead(200, { ...VIDEO, 'content-length': String(all) });
      const more = () => {
        while (written < all && res.write(chunk)) {
          written += chunk.length;
        }
      };
      res.on('drain', more);
      more();
    });
    const got = await sendVideo(ask(), TOKEN, source);
    await got.body?.getReader().read();
    await new Promise((later) => setTimeout(later, 500));
    expect(written).toBeLessThan(all / 4);
  });

  it('lets the API go when the learner leaves', async () => {
    let left: () => void = () => undefined;
    const gone = new Promise<void>((resolve) => (left = resolve));
    const source = await realApi((_req, res) => {
      res.writeHead(200, { ...VIDEO, 'content-length': '1000000' });
      res.write('first');
      res.on('close', left);
    });
    const learner = new AbortController();
    const got = await sendVideo(ask({}, learner.signal), TOKEN, source);
    const rest = got.text().catch(() => 'stopped');
    learner.abort();
    expect(await rest).toBe('stopped');
    await gone;
  });
});
