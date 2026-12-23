import { ERROR_CODES, VideoType } from '@open-lms/contracts';
import { toSafeReference } from '../../_api/reference';
import { apiBaseUrl } from '../../_auth/api-address';

/**
 * Passes an uploaded video on from the API to the browser's player, a part at a time and never
 * the whole file in memory. No sign-in goes along: the token in the address is the credential,
 * and the API checks who it was given to on every request.
 */

/** What a player asks for. */
export type VideoRequest = Pick<Request, 'method' | 'headers' | 'signal'>;

export interface VideoSource {
  baseUrl: string | null;
  fetch?: typeof fetch;
}

const TOKEN = /^[\w-]{1,200}$/;
const ANSWER_WITHIN_MS = 15_000;
const PARTIAL = 206;
const NOT_THAT_RANGE = 416;
const PLAYABLE = new Set([200, PARTIAL, NOT_THAT_RANGE]);
const FORBIDDEN = 403;
const BAD_GATEWAY = 502;
const GATEWAY_TIMEOUT = 504;
const SERVER_ERROR = 500;
const ASKED = ['range', 'if-range'];
const PASSED_ON = ['accept-ranges', 'content-length', 'content-range', 'etag', 'last-modified'];
const OWN_HEADERS = {
  'cache-control': 'no-store',
  'content-disposition': 'inline',
  'cross-origin-resource-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
};

const refuse = (status: number, code: string, requestId: string | null = null): Response =>
  Response.json({ error: { code, requestId } }, { status, headers: OWN_HEADERS });

function chosen(from: Headers, names: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    names.flatMap((name) => {
      const value = from.get(name);
      return value === null ? [] : [[name, value]];
    }),
  );
}

/** Stops waiting for the API after a while, but lets a video that has begun take its time. */
async function ask(request: VideoRequest, address: string, send: typeof fetch): Promise<Response> {
  const slow = new AbortController();
  const timer = setTimeout(() => slow.abort(), ANSWER_WITHIN_MS);
  try {
    return await send(address, {
      method: request.method,
      headers: { ...chosen(request.headers, ASKED), 'accept-encoding': 'identity' },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([request.signal, slow.signal]),
    });
  } finally {
    clearTimeout(timer);
  }
}

async function refusalOf(answer: Response): Promise<Response> {
  const body = (await answer.json().catch(() => null)) as {
    error?: { code?: unknown; requestId?: unknown };
  } | null;
  const code = ERROR_CODES.find((known) => known === body?.error?.code);
  const status = code === undefined || answer.status >= SERVER_ERROR ? BAD_GATEWAY : answer.status;
  return refuse(status, code ?? 'unexpected', toSafeReference(body?.error?.requestId));
}

/** Only a video is let through: anything else would run on this site's own address. */
function videoTypeOf(answer: Response): string | null {
  const type = VideoType.safeParse(answer.headers.get('content-type'));
  return type.success ? type.data : null;
}

async function passOn(answer: Response): Promise<Response> {
  if (!PLAYABLE.has(answer.status)) {
    return refusalOf(answer);
  }
  const headers = { ...OWN_HEADERS, ...chosen(answer.headers, PASSED_ON) };
  if (answer.status === NOT_THAT_RANGE) {
    await answer.body?.cancel();
    return new Response(null, { status: NOT_THAT_RANGE, headers });
  }
  const type = videoTypeOf(answer);
  if (type === null) {
    await answer.body?.cancel();
    return refuse(BAD_GATEWAY, 'unexpected');
  }
  return new Response(answer.body, {
    status: answer.status,
    headers: { ...headers, 'content-type': type },
  });
}

export async function sendVideo(
  request: VideoRequest,
  token: string,
  source: VideoSource = { baseUrl: apiBaseUrl() },
): Promise<Response> {
  if (!TOKEN.test(token)) {
    return refuse(FORBIDDEN, 'playback_expired');
  }
  if (source.baseUrl === null) {
    console.error('API_BASE_URL is not set, so the web app cannot reach the API.');
    return refuse(BAD_GATEWAY, 'unexpected');
  }
  let answer: Response;
  try {
    answer = await ask(request, `${source.baseUrl}/media/videos/${token}`, source.fetch ?? fetch);
  } catch {
    return refuse(GATEWAY_TIMEOUT, 'unreachable');
  }
  return passOn(answer);
}
