import { type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { type Express } from 'express';
import request from 'supertest';

// Streamable HTTP asks the client to accept both; a JSON answer is what this server sends.
const ACCEPT = 'application/json, text/event-stream';

/** A POST to /mcp with this body, as an assistant sends it, with or without a token. */
export function post(app: Express, token: string | undefined, body: string | object) {
  const req = request(app)
    .post('/mcp')
    .set('accept', ACCEPT)
    .set('content-type', 'application/json')
    .send(body);
  return token ? req.set('authorization', `Bearer ${token}`) : req;
}

/** One JSON-RPC request to /mcp, with or without a token. */
export function rpc(app: Express, token: string | undefined, method: string, params = {}) {
  return post(app, token, { jsonrpc: '2.0', id: 1, method, params });
}

export interface Connected {
  client: Client;
  close: () => Promise<void>;
}

function listen(app: Express): Promise<Server> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      resolve(server);
    });
  });
}

/** The official MCP client, signed in with a Bearer token, talking to the app over real HTTP. */
export async function connect(app: Express, token: string): Promise<Connected> {
  const server = await listen(app);
  const { port } = server.address() as AddressInfo;
  const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: 'open-lms-test', version: '0.0.0' });
  await client.connect(transport);
  return {
    client,
    close: async () => {
      await client.close();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
