import type { ApiFailure, ApiResult } from '../../../../_api/admin-call';
import type { DataRefusal } from '../../../_guard/admin-data';

/** Why a read gave no data, in a form that is safe to send to the browser. */
export type Problem = 'signed_out' | 'forbidden' | 'not_found' | 'network' | 'auth' | 'error';

export type Answer<T> =
  { ok: true; data: T } | { ok: false; problem: Problem; requestId: string | null };

export function problemOf(failure: ApiFailure): { problem: Problem; requestId: string | null } {
  switch (failure.kind) {
    case 'signed_out':
    case 'account':
      return { problem: 'signed_out', requestId: null };
    case 'forbidden':
    case 'not_found':
      return { problem: failure.kind, requestId: null };
    case 'unavailable':
      return { problem: failure.reason === 'auth' ? 'auth' : 'network', requestId: null };
    case 'unreadable':
    case 'error':
      return { problem: 'error', requestId: failure.requestId };
    default:
      return { problem: 'error', requestId: null };
  }
}

export const answerOf = <T>(result: ApiResult<T>): Answer<T> =>
  result.ok ? { ok: true, data: result.data } : { ok: false, ...problemOf(result) };

const REFUSALS: Partial<Record<DataRefusal['kind'], Problem>> = {
  signed_out: 'signed_out',
  not_registered: 'signed_out',
  email_not_verified: 'signed_out',
  deactivated: 'signed_out',
  no_admin_access: 'forbidden',
  admin_needs_code: 'forbidden',
  school_admin_needs_code: 'forbidden',
  page_refused: 'forbidden',
  auth_unavailable: 'auth',
  unreachable: 'network',
};

/** What the page is told when the person may no longer read this section at all. */
export const refusedAnswer = ({ kind, requestId }: DataRefusal): Answer<never> => ({
  ok: false,
  problem: REFUSALS[kind] ?? 'error',
  requestId,
});
