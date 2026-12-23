import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { type Request, type Response } from 'express';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { PERSON, testApp } from '../../__tests__/test-app.js';
import { type Principal } from '../../auth/principal.js';
import { type Api } from '../../http/route.js';
import { createMcpServer } from '../server.js';
import { prepareTools, sourcesOf } from '../tools.js';

const Ok = z.object({ ok: z.boolean() });
const ok = () => ({ ok: true });

function declareTools(api: Api): void {
  api.route({
    method: 'get',
    path: '/me',
    access: 'signed-in',
    response: Ok,
    handler: ok,
    mcp: { name: 'get_current_user', description: 'Who I am.' },
  });
  api.route({
    method: 'get',
    path: '/unit-members',
    access: 'people.read',
    query: z.object({
      unitId: z.uuid(),
      limit: z.coerce.number().int().max(100).default(20),
      q: z.string(),
    }),
    response: Ok,
    handler: ok,
    mcp: { name: 'list_unit_members', description: 'People in a unit.' },
  });
  api.route({ method: 'get', path: '/plain', access: 'signed-in', response: Ok, handler: ok });
}

// The list as an MCP client receives it from the SDK's server; listing needs no request.
async function toolsOf(principal: Principal) {
  const tools = prepareTools(testApp(declareTools).api.tools);
  const caller = { principal, req: {} as Request, res: {} as Response, log: () => undefined };
  const server = createMcpServer(tools, caller);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'open-lms-test', version: '0.0.0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  const listed = await client.listTools();
  await client.close();
  return listed.tools;
}

describe('the tool list', () => {
  it('names and describes each flagged route the caller may call', async () => {
    const tools = await toolsOf(PERSON);
    expect(tools.map(({ name, description }) => ({ name, description }))).toEqual([
      { name: 'get_current_user', description: 'Who I am.' },
      { name: 'list_unit_members', description: 'People in a unit.' },
    ]);
  });

  it('advertises read-only behavior with and without query parameters', async () => {
    const tools = await toolsOf(PERSON);
    expect(tools).toHaveLength(2);
    for (const tool of tools) {
      expect(tool.annotations).toEqual({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
    }
  });

  it('leaves out a tool whose permission the caller lacks', async () => {
    const learner = { ...PERSON, roles: [], permissions: [] };
    expect((await toolsOf(learner)).map((tool) => tool.name)).toEqual(['get_current_user']);
  });

  it('asks for no arguments when the route has no params or query', async () => {
    expect((await toolsOf(PERSON))[0]?.inputSchema).toEqual({ type: 'object', properties: {} });
  });

  it("asks for the route's query fields as its arguments", async () => {
    const schema = (await toolsOf(PERSON))[1]?.inputSchema;
    expect(schema?.type).toBe('object');
    expect(Object.keys(schema?.properties ?? {})).toEqual(['unitId', 'limit', 'q']);
    expect(schema?.required).toEqual(['unitId', 'q']);
  });

  it('refuses, when the tools are prepared, a route whose query is not an object schema', () => {
    const { api } = testApp((a) =>
      a.route({
        method: 'get',
        path: '/odd',
        access: 'signed-in',
        query: z.string(),
        response: Ok,
        handler: ok,
        mcp: { name: 'odd_tool', description: 'Odd.' },
      }),
    );
    expect(() => prepareTools(api.tools)).toThrow(/GET \/odd: .*query.*z\.object/);
  });
});

describe('the arguments of a call', () => {
  it('fill the path params the path names, and the query with the rest', () => {
    const args = { unitId: 'u-1', limit: 5, q: 'ada' };
    expect(sourcesOf('/units/:unitId/members', args)).toEqual({
      params: { unitId: 'u-1' },
      query: { limit: 5, q: 'ada' },
    });
  });

  it('are empty when the call sends none', () => {
    expect(sourcesOf('/me', undefined)).toEqual({ params: {}, query: {} });
  });
});
