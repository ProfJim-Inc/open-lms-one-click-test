import 'server-only';
import { ERROR_CODES, type ErrorCode } from '@open-lms/contracts';
import { z } from 'zod';
import { apiBaseUrl, getAccessToken, isRenewalPending } from '../_auth/session';
import { toSafeReference } from './reference';

/**
 * Why a call failed: one of the API's own codes, `unreachable` when no answer came, or
 * `unexpected` for an answer this build cannot read. Never the API's own words.
 */
export type FailureCode = ErrorCode | 'unreachable' | 'unexpected';

export interface ApiFailure {
  code: FailureCode;
  /** The HTTP status the API answered with; 0 when there was no answer. */
  status: number;
  /** A reference support can look up; safe to show. */
  requestId: string | null;
  /** What the API refused, as `body.email` or `query.cursor`, when it said. */
  paths?: string[];
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; failure: ApiFailure };

export interface ApiCall<T> {
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  path: string;
  query?: Readonly<Record<string, string | undefined>>;
  body?: unknown;
  /** A file to send as it is, in place of a JSON `body`. */
  file?: { type: string; bytes: ArrayBuffer };
  /** The agreed shape of the answer. Anything it does not name is dropped. */
  shape: z.ZodType<T>;
  /** For a call the API works on for longer before it answers; eight seconds otherwise. */
  timeoutMs?: number;
}
/** A call whose answer is read some other way than as JSON. */
export type ApiAsk = Omit<ApiCall<unknown>, 'shape'>;

export interface ApiCallContext {
  /** The sign-in could not be renewed just now, which is not the same as being signed out. */
  renewalPending?: boolean;
  token: string | null;
  baseUrl: string | null;
  fetch?: typeof fetch;
}

const TIMEOUT_MS = 8000;
const AUTH_UNAVAILABLE = 503;
const SIGNED_OUT = 401;
const NO_ANSWER = 0;
const REQUEST_ID_HEADER = 'x-request-id';

const FailureBody = z.object({
  error: z.object({
    code: z.string(),
    requestId: z.string().optional(),
    details: z
      .array(z.object({ path: z.string() }))
      .optional()
      .catch(undefined),
  }),
});

const failed = <T>(
  code: FailureCode,
  status: number,
  requestId: string | null,
  paths?: string[],
): ApiResult<T> => ({
  ok: false,
  failure: { code, status, requestId, ...(paths ? { paths } : {}) },
});

const knownCode = (code: string | undefined): FailureCode =>
  ERROR_CODES.find((known) => known === code) ?? 'unexpected';

function addressOf(baseUrl: string, call: ApiAsk): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(call.query ?? {})) {
    if (value !== undefined) {
      query.set(name, value);
    }
  }
  const text = query.toString();
  return `${baseUrl}${call.path}${text ? `?${text}` : ''}`;
}

function requestOf(token: string, call: ApiAsk): RequestInit {
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
    accept: 'application/json',
  };
  const json = call.body === undefined ? undefined : JSON.stringify(call.body);
  if (call.file) {
    headers['content-type'] = call.file.type;
  } else if (json !== undefined) {
    headers['content-type'] = 'application/json';
  }
  return {
    method: call.method,
    headers,
    body: call.file?.bytes ?? json,
    cache: 'no-store',
    signal: AbortSignal.timeout(call.timeoutMs ?? TIMEOUT_MS),
  };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** What an answer of the API says, whichever way it was asked. */
export async function readAnswer<T>(
  response: Response,
  shape: z.ZodType<T>,
): Promise<ApiResult<T>> {
  const json = await readJson(response);
  const headerId = response.headers.get(REQUEST_ID_HEADER);
  if (response.ok) {
    const body = shape.safeParse(json);
    return body.success
      ? { ok: true, data: body.data }
      : failed('unexpected', response.status, toSafeReference(headerId));
  }
  const parsed = FailureBody.safeParse(json);
  const error = parsed.success ? parsed.data.error : undefined;
  const requestId = toSafeReference(error?.requestId ?? headerId);
  const paths = error?.details?.map((detail) => detail.path);
  return failed(knownCode(error?.code), response.status, requestId, paths);
}

async function contextOfRequest(): Promise<ApiCallContext> {
  return {
    token: await getAccessToken(),
    renewalPending: await isRenewalPending(),
    baseUrl: apiBaseUrl(),
  };
}

/** Sends a call as the signed-in person: the API's own answer, or why there is none. */
export async function askApi(call: ApiAsk, context?: ApiCallContext): Promise<ApiResult<Response>> {
  const {
    token,
    renewalPending,
    baseUrl,
    fetch: send = fetch,
  } = context ?? (await contextOfRequest());
  if (token === null) {
    return renewalPending
      ? failed('auth_unavailable', AUTH_UNAVAILABLE, null)
      : failed('unauthenticated', SIGNED_OUT, null);
  }
  if (baseUrl === null) {
    console.error('API_BASE_URL is not set, so the web app cannot reach the API.');
    return failed('unexpected', NO_ANSWER, null);
  }
  try {
    return { ok: true, data: await send(addressOf(baseUrl, call), requestOf(token, call)) };
  } catch {
    return failed('unreachable', NO_ANSWER, null);
  }
}

/**
 * One call to the LMS API as the signed-in person, made on the web server. The token comes from
 * the session seam and goes nowhere but the `authorization` header.
 */
export async function callApi<T>(
  call: ApiCall<T>,
  context?: ApiCallContext,
): Promise<ApiResult<T>> {
  const asked = await askApi(call, context);
  return asked.ok ? readAnswer(asked.data, call.shape) : asked;
}
