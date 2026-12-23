import 'server-only';
import { MY_COURSES_PATH } from '../(learner)/_ui/routes';
import type { BrandPicture } from '@open-lms/contracts';
import type { ApiFailure, ApiResult } from '../_api/call';

/**
 * The browser's way to the learner API calls: same-origin route handlers that run the call on the
 * web server, where the access token is. They are plain addresses (not server actions) so the
 * last progress report can still be sent with `keepalive` while the page is going away.
 */

const SAME_ORIGIN = 'same-origin';
const READ_ONLY = new Set(['GET', 'HEAD']);
const ANSWER_HEADERS = {
  'cache-control': 'no-store',
  'cross-origin-resource-policy': SAME_ORIGIN,
  'x-content-type-options': 'nosniff',
};
const SERVER_ERROR = 500;
const FIRST_FAILURE_STATUS = 400;

function hostOf(origin: string | null): string | null {
  return origin !== null && URL.canParse(origin) ? new URL(origin).host : null;
}

// A proxy in front of the web server may rewrite Host and pass the public one on.
function ownHosts(request: Request): (string | null | undefined)[] {
  const forwarded = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  return [request.headers.get('host'), forwarded].filter(Boolean);
}

/**
 * True for a request made by this site's own pages. A browser says where a request comes from in
 * `Sec-Fetch-Site`; one too old to send it must name this site as the `Origin` of a write.
 */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) {
    return site === SAME_ORIGIN;
  }
  const origin = hostOf(request.headers.get('origin'));
  if (origin === null) {
    return READ_ONLY.has(request.method);
  }
  return ownHosts(request).includes(origin);
}

const answer = (status: number, body: unknown): Response =>
  Response.json(body, { status, headers: ANSWER_HEADERS });

const refuse = (
  status: number,
  code: string,
  requestId: string | null = null,
  paths?: readonly string[],
): Response => answer(status, { error: { code, requestId, ...(paths ? { paths } : {}) } });

/**
 * A failure of the server's own is always a 500 here, never a 502, 503 or 504: a host may put its
 * own page in place of those (DigitalOcean does), and the page would lose the code it explains.
 */
function statusOf({ code, status }: ApiFailure): number {
  const isRefusal = status >= FIRST_FAILURE_STATUS && status < SERVER_ERROR;
  return isRefusal && code !== 'unexpected' && code !== 'unreachable' ? status : SERVER_ERROR;
}

async function jsonBody(request: Request): Promise<{ value: unknown } | null> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return null;
  }
  try {
    return { value: await request.json() };
  } catch {
    return null;
  }
}

export interface LearnerRouteInput<P> {
  params: P;
  /** The parsed JSON body; undefined for a route that takes none. */
  body: unknown;
}

type Run<T, P> = (input: LearnerRouteInput<P>, request: Request) => Promise<ApiResult<T>>;

/** The kind of error only: its words may hold what a learner sent. */
function logCrash(error: unknown): void {
  console.error('A learner route failed:', error instanceof Error ? error.name : 'unknown');
}

export interface RouteOptions {
  /** The route takes a JSON body. */
  body?: boolean;
  /** The page has words for what the API names in a refusal, so it is passed on. Never its text. */
  paths?: boolean;
}

/** Declares a learner route handler: refuses other sites, runs the call, answers without detail. */
export function learnerRoute<T, P = object>(run: Run<T, P>, options: RouteOptions = {}) {
  return async function handler(
    request: Request,
    context: { params: Promise<P> },
  ): Promise<Response> {
    if (!isSameOrigin(request)) {
      return refuse(403, 'forbidden');
    }
    const body = options.body ? await jsonBody(request) : { value: undefined };
    if (body === null) {
      return refuse(FIRST_FAILURE_STATUS, 'validation_failed');
    }
    try {
      const result = await run({ params: await context.params, body: body.value }, request);
      if (result.ok) {
        return answer(200, result.data);
      }
      const { code, requestId, paths } = result.failure;
      return refuse(statusOf(result.failure), code, requestId, options.paths ? paths : undefined);
    } catch (error) {
      logCrash(error);
      return refuse(SERVER_ERROR, 'unexpected');
    }
  };
}

// The address changes with the picture, so the browser may keep it; no shared cache may.
const KEEP_A_DAY = 'private, max-age=86400';

/** Declares a learner route that answers a picture's own bytes. */
export function learnerPicture(read: () => Promise<ApiResult<BrandPicture>>) {
  return async function handler(request: Request): Promise<Response> {
    if (!isSameOrigin(request)) {
      return refuse(403, 'forbidden');
    }
    try {
      const result = await read();
      if (!result.ok) {
        return refuse(statusOf(result.failure), result.failure.code, result.failure.requestId);
      }
      const { contentType, data } = result.data;
      return new Response(Buffer.from(data, 'base64'), {
        headers: { ...ANSWER_HEADERS, 'cache-control': KEEP_A_DAY, 'content-type': contentType },
      });
    } catch (error) {
      logCrash(error);
      return refuse(SERVER_ERROR, 'unexpected');
    }
  };
}

const SEE_OTHER = 303;

const sendOn = (location: string): Response =>
  new Response(null, {
    status: SEE_OTHER,
    headers: { ...ANSWER_HEADERS, location, 'referrer-policy': 'no-referrer' },
  });

/**
 * Declares a learner route for a form that opens in a new tab: `decide` does the work and says
 * where the tab goes next. The click itself is the navigation, so no pop-up blocker steps in.
 */
export function learnerRedirect<P = object>(decide: (params: P) => Promise<string>) {
  return async function handler(
    request: Request,
    context: { params: Promise<P> },
  ): Promise<Response> {
    if (!isSameOrigin(request)) {
      return refuse(403, 'forbidden');
    }
    try {
      return sendOn(await decide(await context.params));
    } catch (error) {
      logCrash(error);
      return sendOn(MY_COURSES_PATH);
    }
  };
}
