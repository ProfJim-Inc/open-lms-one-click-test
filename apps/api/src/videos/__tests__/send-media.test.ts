import { once } from 'node:events';
import { get, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import express, { type NextFunction, type Request, type Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryMediaStore } from '../../storage/memory-multipart.js';
import { STRETCH_BYTES } from '../range.js';
import { sendMedia, type Sending } from '../send-media.js';

const file = { storageKey: 'k', byteSize: 2 * STRETCH_BYTES, contentType: 'video/mp4' } as const;
let server: Server;
afterEach(() => void server.close());

/** Sends one file whose stretches come from `bodies`. */
async function serving(bodies: Readable[], check: Sending['check'] = () => Promise.resolve()) {
  const failed = vi.fn<(code: unknown, begun: boolean) => void>();
  const store = memoryMediaStore();
  const all = { length: STRETCH_BYTES, totalLength: file.byteSize, contentType: file.contentType };
  store.get = () => Promise.resolve({ body: bodies.shift() ?? Readable.from([]), ...all });
  const app = express();
  app.get('/', (req, res) => sendMedia({ store, file, check }, req, res));
  app.use((err: { code?: unknown }, _req: Request, res: Response, _next: NextFunction) => {
    failed(err.code, res.headersSent);
    res.destroy();
  });
  server = app.listen(0);
  await once(server, 'listening');
  return { failed, port: (server.address() as AddressInfo).port };
}

const full = (): Readable => Readable.from([Buffer.alloc(STRETCH_BYTES)]);

/** Gives these bytes and then nothing more, without an end. */
function silentAfter(bytes: number): Readable {
  const body = new Readable({ read: () => undefined });
  body.push(Buffer.alloc(bytes));
  return body;
}

/** Leaves once this much has come. */
function leaveAfter(port: number, bytes: number): Promise<void> {
  return new Promise((resolve) => {
    let got = 0;
    const req = get({ port }, (res) => {
      res.on('data', (chunk: Buffer) => {
        got += chunk.length;
        if (got >= bytes) {
          req.destroy();
          resolve();
        }
      });
      res.on('error', () => undefined);
    });
    req.on('error', () => undefined);
  });
}

function load(port: number): Promise<void> {
  return new Promise((resolve) => {
    get({ port }, (res) => {
      res.resume().on('error', () => undefined);
      res.on('close', resolve);
    }).on('error', () => resolve());
  });
}

describe('sending a video', () => {
  it.each([
    ['first', () => [silentAfter(1000)], 1000],
    ['second', () => [full(), silentAfter(1000)], STRETCH_BYTES + 1000],
  ])(
    'lets go of storage that is silent in its %s stretch when the player leaves',
    async (...at) => {
      const bodies = at[1]();
      const silent = bodies.at(-1);
      const { failed, port } = await serving(bodies);
      await leaveAfter(port, at[2]);
      await vi.waitFor(() => expect(silent?.destroyed).toBe(true));
      expect(failed).not.toHaveBeenCalled();
    },
  );

  it('passes on a failure of the check half way, so that it is logged', async () => {
    const { failed, port } = await serving([full(), full()], () =>
      Promise.reject(new Error('no database')),
    );
    await load(port);
    expect(failed).toHaveBeenCalledExactlyOnceWith('internal', true);
  });

  it('can still answer in words when storage fails before the first byte', async () => {
    const broken = new Readable({ read: () => void broken.destroy(new Error('reset')) });
    const { failed, port } = await serving([broken]);
    await load(port);
    expect(failed).toHaveBeenCalledExactlyOnceWith('storage_unavailable', false);
  });
});
