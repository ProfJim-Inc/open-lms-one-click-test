import 'server-only';
import type { ErrorCode } from '@open-lms/contracts';
import { callApi, type ApiCall, type ApiCallContext, type ApiFailure as Failure } from './call';

/** Why a call to the API gave no data, as the reasons the admin screens have words for. */
export type ApiFailure =
  | { kind: 'signed_out' }
  | { kind: 'account'; state: AccountState }
  | { kind: 'forbidden' }
  | { kind: 'not_found' }
  /** Refused as things stand; `paths` names what, as `body.name` or `children`, when the API says. */
  | { kind: 'conflict'; paths?: string[] }
  /** The API refused the input; `paths` names what, as `body.email` or `query.cursor`. */
  | { kind: 'invalid'; paths: string[] }
  /** The API stopped a search that took too long. */
  | { kind: 'too_broad' }
  | { kind: 'unavailable'; reason: 'auth' | 'network' }
  /** The API said yes in a shape this build cannot read: a change may have been made. */
  | { kind: 'unreadable'; requestId: string | null }
  | { kind: 'error'; requestId: string | null };

export type AccountState = 'not_registered' | 'email_not_verified' | 'deactivated';
export type ApiResult<T> = { ok: true; data: T } | ({ ok: false } & ApiFailure);
export type ApiSession = ApiCallContext;

export interface ApiRequest<T> extends Omit<ApiCall<T>, 'method'> {
  /** Defaults to GET. */
  method?: ApiCall<T>['method'];
}

const NO_ANSWER = 0;
const FORBIDDEN = 403;

interface Refusal {
  status: number;
  failure: (from: Failure) => ApiFailure;
}
const account = (state: AccountState): Refusal => ({
  status: FORBIDDEN,
  failure: () => ({ kind: 'account', state }),
});

// A status and its code must agree: a proxy's own 404 page is an error, not "no such person".
const REFUSALS: Partial<Record<ErrorCode, Refusal>> = {
  unauthenticated: { status: 401, failure: () => ({ kind: 'signed_out' }) },
  forbidden: { status: FORBIDDEN, failure: () => ({ kind: 'forbidden' }) },
  not_registered: account('not_registered'),
  email_not_verified: account('email_not_verified'),
  deactivated: account('deactivated'),
  not_found: { status: 404, failure: () => ({ kind: 'not_found' }) },
  conflict: {
    status: 409,
    failure: ({ paths = [] }) =>
      paths.length > 0 ? { kind: 'conflict', paths } : { kind: 'conflict' },
  },
  validation_failed: {
    status: 400,
    failure: ({ paths = [] }) => ({ kind: 'invalid', paths }),
  },
  query_too_broad: { status: 400, failure: () => ({ kind: 'too_broad' }) },
  auth_unavailable: { status: 503, failure: () => ({ kind: 'unavailable', reason: 'auth' }) },
};

const saidYes = (status: number): boolean => status >= 200 && status < 300;

/** A failed call's reason, for a caller that reads one code of its own first. */
export function reasonOf(failure: Failure, method: string): ApiFailure {
  const { code, status, requestId } = failure;
  if (code === 'unreachable') {
    return { kind: 'unavailable', reason: 'network' };
  }
  const refusal = code === 'unexpected' ? undefined : REFUSALS[code];
  if (refusal?.status === status) {
    return refusal.failure(failure);
  }
  if (status !== NO_ANSWER) {
    // The path can hold a search, so only the method, status and reference are logged.
    console.error(`API ${method} answered ${status} (reference ${requestId ?? 'none'}).`);
  }
  return { kind: saidYes(status) ? 'unreadable' : 'error', requestId };
}

/** `callApi` for the admin screens: the same call, with a failure said as a reason to show. */
export async function callAdminApi<T>(
  request: ApiRequest<T>,
  session?: ApiSession,
): Promise<ApiResult<T>> {
  const method = request.method ?? 'GET';
  const answer = await callApi({ ...request, method }, session);
  return answer.ok ? answer : { ok: false, ...reasonOf(answer.failure, method) };
}
