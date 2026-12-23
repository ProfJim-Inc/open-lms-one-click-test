import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { callTool } from './call-tool.js';
import { type Caller } from './caller.js';
import { toolsFor, type PreparedTool } from './tools.js';

// The SDK checks the arguments with the route's own schemas first; the route then checks them
// again as it checks any request, and stays the authority.
function register(server: McpServer, { route, input }: PreparedTool, caller: Caller): void {
  const { name, description } = route.mcp;
  const annotations = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  };
  if (input) {
    server.registerTool(name, { description, annotations, inputSchema: input }, (args) =>
      callTool(route, args, caller),
    );
  } else {
    server.registerTool(name, { description, annotations }, () =>
      callTool(route, undefined, caller),
    );
  }
}

/**
 * An MCP server for one request and one caller. Only the tools they may call are registered, so
 * the list shows no others and calling one is "not found", the same as a tool that does not exist.
 */
export function createMcpServer(tools: readonly PreparedTool[], caller: Caller): McpServer {
  const server = new McpServer({ name: 'open-lms', version: process.env.APP_VERSION ?? 'dev' });
  for (const tool of toolsFor(caller.principal, tools)) {
    register(server, tool, caller);
  }
  return server;
}
