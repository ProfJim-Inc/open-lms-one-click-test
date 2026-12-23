// @vitest-environment node
import {
  createServer,
  get,
  type IncomingMessage,
  type RequestListener,
  type Server,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { answerVideo } from '../answer-video';

const TOKEN = 'invented-address';
const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
});

async function listen(answer: RequestListener): Promise<string> {
  const server = createServer(answer);
  servers.push(server);
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

/** The web app in front of an API that answers this way. */
async function site(api: RequestListener): Promise<string> {
  const baseUrl = await listen(api);
  return listen((req, res) => void answerVideo(req, res, TOKEN, { baseUrl }));
}

const part: RequestListener = (req, res) => {
  const [first, last] = (/=(\d+)-(\d+)/.exec(req.headers.range ?? '') ?? []).slice(1).map(Number);
  const length = (last ?? 0) - (first ?? 0) + 1;
  res.writeHead(206, {
    'content-type': 'video/mp4',
    'accept-ranges': 'bytes',
    'content-range': `bytes ${first}-${last}/900`,
    'content-length': length,
  });
  res.end(req.method === 'HEAD' ? undefined : 'x'.repeat(length));
};

describe('what reaches the player', () => {
  it('is the part it asked for, with its length: Safari begins with two bytes', async () => {
    const got = await fetch(await site(part), { headers: { range: 'bytes=0-1' } });
    expect(got.status).toBe(206);
    expect(got.headers.get('content-length')).toBe('2');
    expect(got.headers.get('content-range')).toBe('bytes 0-1/900');
    expect(got.headers.has('transfer-encoding')).toBe(false);
    expect(await got.text()).toBe('xx');
  });

  it('is the length alone for a question about the file', async () => {
    const got = await fetch(await site(part), { method: 'HEAD', headers: { range: 'bytes=0-9' } });
    expect(got.headers.get('content-length')).toBe('10');
    expect(await got.text()).toBe('');
  });

  it.each(['POST', 'PUT', 'DELETE'])(
    'is nothing for %s, which never reaches the API',
    async (method) => {
      let reached = false;
      const address = await site((_req, res) => {
        reached = true;
        res.end();
      });
      expect((await fetch(address, { method })).status).toBe(405);
      expect(reached).toBe(false);
    },
  );

  it('ends when the API stops half way, and the site stays up', async () => {
    const address = await site((req, res) => {
      if (req.headers.range) {
        part(req, res);
        return;
      }
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': '1000' });
      res.write('half');
      setTimeout(() => res.destroy(), 50);
    });
    const broken = await fetch(address);
    await expect(broken.text()).rejects.toThrow();
    expect((await fetch(address, { headers: { range: 'bytes=0-1' } })).status).toBe(206);
  });

  it('lets the API go when the learner leaves', async () => {
    let gone: () => void = () => undefined;
    const left = new Promise<void>((resolve) => (gone = resolve));
    const address = await site((_req, res) => {
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': '1000000' });
      res.write('first');
      res.on('close', gone);
    });
    const answer = await new Promise<IncomingMessage>((resolve) => get(address, resolve));
    answer.on('error', () => undefined);
    answer.destroy();
    await left;
  });
});
