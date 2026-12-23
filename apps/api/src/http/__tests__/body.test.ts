import { createServer, request } from 'node:http';
import { type AddressInfo } from 'node:net';
import express from 'express';
import { expect, it } from 'vitest';
import { readBody } from '../body.js';

it('cuts off a body that takes too long to arrive', async () => {
  const app = express();
  app.post('/', async (req, res) => {
    res.json(await readBody(req, res, undefined, 50));
  });
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const headers = { 'content-type': 'application/json', 'content-length': '100' };
  const cut = await new Promise<string>((resolve) => {
    const sending = request({ port, host: '127.0.0.1', method: 'POST', headers });
    sending.on('response', () => resolve('answered'));
    sending.on('error', () => resolve('cut off'));
    sending.write('{');
  });
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  expect(cut).toBe('cut off');
});
