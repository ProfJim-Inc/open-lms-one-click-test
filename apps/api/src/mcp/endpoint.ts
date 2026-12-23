import { type Express, type Request, type Response } from 'express';
import { type Principal } from '../auth/principal.js';
import { type Log } from '../http/request-context.js';
import { readBody } from '../http/body.js';
import { type Authenticate, type RouteTool } from '../http/route.js';
import { refuseBatch } from './batch.js';
import { logRefusedSignIn, logToolList } from './events.js';
import { rpcError } from './json-rpc.js';
import { refuseForeignOrigin } from './origin.js';
import { prepareTools, toolsFor } from './tools.js';

export interface McpOptions {
  tools: readonly RouteTool[];
  authenticate: Authenticate;
  challenge: string;
  log: Log;
  allowedOrigins: readonly string[];
}

const isToolList = (body: unknown): boolean =>
  typeof body === 'object' &&
  body !== null &&
  (body as { method?: unknown }).method === 'tools/list';

function signInWith({ authenticate, log, challenge }: McpOptions) {
  return async (req: Request, res: Response): Promise<Principal> => {
    const principal = await authenticate(req).catch((err: unknown) => {
      res.locals.mcpChallenge = challenge;
      logRefusedSignIn(log, res, err);
      throw err;
    });
    res.locals.userId = principal.id;
    return principal;
  };
}

/**
 * Serves AI assistants at /mcp (Streamable HTTP). It is mounted beside the routes because it
 * speaks a protocol rather than answering one route, with its own token audience. Each tool
 * call runs its route's own steps as the caller.
 */
export function mountMcp(app: Pick<Express, 'route'>, options: McpOptions): void {
  const tools = prepareTools(options.tools);
  // The SDK loads only here, once /mcp is mounted, so with MCP off none of it loads.
  const sdk = import('./answer.js');
  const signIn = signInWith(options);
  // A GET would open a stream for messages from the server, which a stateless one never sends.
  const notAllowed = async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (refuseForeignOrigin(req, res, options)) {
      return;
    }
    await signIn(req, res);
    res.status(405).set('Allow', 'POST').json(rpcError(-32000, 'Method not allowed'));
  };
  app
    .route('/mcp')
    .post(async (req, res) => {
      res.set('Cache-Control', 'no-store');
      if (refuseForeignOrigin(req, res, options)) {
        return;
      }
      const principal = await signIn(req, res);
      // Read with the API's own parser and limit, not the SDK's larger one.
      const body = await readBody(req, res);
      const caller = { principal, req, res, log: options.log };
      if (refuseBatch(caller, body)) {
        return;
      }
      const { answer } = await sdk;
      await answer(tools, caller, body);
      if (isToolList(body)) {
        logToolList(caller, toolsFor(principal, tools).length);
      }
    })
    .get(notAllowed)
    .delete(notAllowed);
}
