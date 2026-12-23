import { type Express, type Request, type Response } from 'express';
import { type ZodType } from 'zod';
import { type ErrorDetail } from '@open-lms/contracts';
import { type Principal } from '../auth/principal.js';
import { ApiError } from '../errors.js';
import { answer } from './answer.js';
import { whoMayCall, type Access, type Authenticate, type Reach } from './access.js';
import { checkMediaType, readBody } from './body.js';
import { checkCacheControl } from './cache-control.js';
import { checkMcpFlag, type McpFlag } from './mcp-flag.js';
import { rawBodyOf, type RawBody } from './raw-body.js';
import { keepShapes, type ForTheDocument } from './route-shapes.js';
import { requestIdOf, requestLog, silentLog, type Log } from './request-context.js';

export { allows, anyOf, overUnits } from './access.js';
export type { Access, AnyOf, Authenticate, UnitAccess } from './access.js';
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Part = 'params' | 'query' | 'body';

export interface RouteInput<A extends Access, P, Q, B> extends Reach<A> {
  principal: A extends 'public' ? undefined : Principal;
  /** The id this request is logged under, for records that must be traced back to it. */
  requestId: string;
  params: P;
  query: Q;
  body: B;
  /** The body as it arrives, for a route that says `rawBody`. */
  raw: RawBody;
  /** Domain events; each line already carries the request's id and the caller. */
  log: Log;
}

export interface RouteSpec<A extends Access, P, Q, B, R> extends ForTheDocument {
  method: Method;
  path: string;
  /** Who may call it. There is no default, so a route cannot be added without deciding. */
  access: A;
  params?: ZodType<P>;
  query?: ZodType<Q>;
  body?: ZodType<B>;
  /** The media type of a body the handler reads itself, from `raw`. Not together with `body`. */
  rawBody?: string;
  /**
   * Answers with something other than JSON, from what the handler returned. Until it has sent
   * headers it may still throw an `ApiError`. Such a route lists what it answers in `sends` and
   * `statuses`, and cannot be an MCP tool.
   */
  send?: (result: R, req: Request, res: Response) => Promise<void>;
  /**
   * The answer is passed through this, so a field the shape does not name is never sent. It
   * must read and write the same type: a shape that transforms would fail when answering.
   */
  response: ZodType<R, R>;
  status?: number | ((result: R) => number);
  /**
   * Set on a successful answer only, so an error is never cached as if it were the answer.
   * `public` is refused unless `access` is `public` too: see `checkCacheControl`.
   * Without it, a route that needs sign-in answers `no-store` and a public one sends none.
   */
  cacheControl?: 'no-store' | `public, max-age=${number}`;
  /** Offers the route as an MCP tool too; see docs/architecture/mcp-server.md. */
  mcp?: McpFlag | McpFlag[];
  handler: (input: RouteInput<A, P, Q, B>) => NoInfer<R> | Promise<NoInfer<R>>;
}

export interface RouteInfo {
  method: Method;
  path: string;
  access: Access;
  mcp?: McpFlag | McpFlag[];
}

/** Where a route reads its params and query: the request, or an MCP tool call's arguments. */
export interface Sources {
  params: unknown;
  query: unknown;
}

/** A route's own steps, from sign-in to the response shape, with the params and query given. */
export type RunRoute = (
  req: Request,
  res: Response,
  sources: Sources,
  as: Authenticate,
) => Promise<unknown>;

export interface RouteTool extends RouteInfo {
  mcp: McpFlag;
  params?: ZodType;
  query?: ZodType;
  run: RunRoute;
}

export interface Api {
  route<A extends Access, P, Q, B, R>(spec: RouteSpec<A, P, Q, B, R>): void;
  readonly routes: readonly RouteInfo[];
  /** The routes flagged `mcp`. */
  readonly tools: readonly RouteTool[];
}

interface Refusable extends Pick<RouteInfo, 'path' | 'access'> {
  params?: ZodType;
}

// Which ids were probed, but only as the route itself reads them: a raw value that fails the
// route's own params schema is never logged, nor are the query and body. They are nested so a
// param such as `userId` cannot be overwritten by the caller's.
function logRefusal(log: Log, spec: Refusable, rawParams: unknown): void {
  const parsed = spec.params?.safeParse(rawParams);
  const params = parsed?.success ? { params: parsed.data } : {};
  log({
    level: 'info',
    msg: 'access refused',
    route: spec.path,
    permission: spec.access,
    ...params,
  });
}

interface Schemas<P, Q, B> {
  params?: ZodType<P>;
  query?: ZodType<Q>;
  body?: ZodType<B>;
  rawBody?: string;
}

async function readInput<P, Q, B>(
  spec: Schemas<P, Q, B>,
  req: Request,
  res: Response,
  sources: Sources,
) {
  const details: ErrorDetail[] = [];
  const read = <T>(part: Part, schema: ZodType<T> | undefined, value: unknown): T => {
    const parsed = schema?.safeParse(value);
    if (!parsed || parsed.success) {
      return parsed?.data as T;
    }
    for (const issue of parsed.error.issues) {
      details.push({ path: [part, ...issue.path].join('.'), message: issue.message });
    }
    return undefined as T;
  };
  const body = spec.body ? await readBody(req, res) : undefined;
  const input = {
    params: read('params', spec.params, sources.params),
    query: read('query', spec.query, sources.query),
    body: read('body', spec.body, body),
  };
  if (details.length > 0) {
    throw new ApiError('validation_failed', 'Some of the input is not valid', details);
  }
  checkMediaType(req, spec.rawBody);
  return { ...input, raw: rawBodyOf(req) };
}

function routeRunner<A extends Access, P, Q, B, R>(
  spec: RouteSpec<A, P, Q, B, R>,
  authenticate: Authenticate,
  log: Log,
) {
  // The HTTP route and its MCP tool run these same steps, so a tool cannot skip one.
  return async (req: Request, res: Response, sources: Sources, as = authenticate): Promise<R> => {
    const routeLog = requestLog(log, res);
    const refused = () => logRefusal(routeLog, spec, sources.params);
    const caller = await whoMayCall(spec.access, req, res, as, refused);
    const input = await readInput(spec, req, res, sources);
    const context = { ...caller, requestId: requestIdOf(res), ...input, log: routeLog };
    const result = await spec.handler(context as RouteInput<A, P, Q, B>);
    return spec.response.parse(result);
  };
}

/** The only way to add a route: it checks who is calling, then the input, then the answer. */
export function createApi(
  app: Pick<Express, Method>,
  authenticate: Authenticate,
  log: Log = silentLog,
): Api {
  const routes: RouteInfo[] = [];
  const tools: RouteTool[] = [];
  return {
    routes,
    tools,
    route<A extends Access, P, Q, B, R>(spec: RouteSpec<A, P, Q, B, R>) {
      const { method, path, access, mcp, params, query } = spec;
      const flags = checkMcpFlag(spec, routes);
      checkCacheControl(spec);
      routes.push(keepShapes({ method, path, access, ...(mcp && { mcp }) }, spec));
      const run = routeRunner(spec, authenticate, log);
      for (const mcp of flags) {
        tools.push({ method, path, access, mcp, params, query, run });
      }
      app[spec.method](spec.path, async (req, res) => {
        await answer(spec, await run(req, res, req), req, res);
      });
    },
  };
}
