import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { PERSON, signedInAs } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';
import { testAccess } from './access-fixture.js';
import { rpc } from './mcp-client.js';

const loaded = vi.hoisted(() => new Set<string>());

// A mock's factory runs only when its module is first imported, so the set records what loaded.
vi.mock('@modelcontextprotocol/sdk/server/mcp.js', async (original) => {
  loaded.add('sdk server');
  return original();
});
vi.mock('@modelcontextprotocol/sdk/server/streamableHttp.js', async (original) => {
  loaded.add('sdk transport');
  return original();
});
vi.mock('../answer.js', async (original) => {
  loaded.add('answer');
  return original();
});

// In order: the first proves nothing loads while off, the second that the check sees a load.
describe('loading the MCP SDK', () => {
  it('loads none of it while MCP is off', async () => {
    const res = await request(createApp({ mcp: undefined })).post('/mcp');
    expect(res.status).toBe(404);
    expect([...loaded]).toEqual([]);
  });

  it('loads it once MCP is on, to answer', async () => {
    const app = createApp({
      mcp: testAccess(signedInAs(PERSON)),
      authenticate: signedInAs(PERSON),
    });
    expect((await rpc(app, undefined, 'tools/list')).status).toBe(200);
    expect([...loaded].sort()).toEqual(['answer', 'sdk server', 'sdk transport']);
  });
});
