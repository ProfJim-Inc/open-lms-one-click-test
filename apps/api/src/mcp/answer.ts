import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { type Caller } from './caller.js';
import { createMcpServer } from './server.js';
import { type PreparedTool } from './tools.js';

const ignore = (): undefined => undefined;

/**
 * Answers one JSON-RPC message with the SDK. Stateless: a server and transport per request and
 * no session store, so any instance answers.
 */
export async function answer(
  tools: readonly PreparedTool[],
  caller: Caller,
  body: unknown,
): Promise<void> {
  const { req, res } = caller;
  const server = createMcpServer(tools, caller);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on('close', () => {
    transport.close().catch(ignore);
    server.close().catch(ignore);
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
}
