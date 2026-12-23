import 'server-only';
import { revalidatePath } from 'next/cache';
import type { ApiFailure } from '../../../../../_api/admin-call';
import type { ToolReason } from '../_copy/reasons';

export interface Refused {
  kind: 'refused';
  reason: ToolReason;
  /** The API's reference for an error, for support. */
  requestId: string | null;
}

export const refused = (reason: ToolReason, requestId: string | null = null): Refused => ({
  kind: 'refused',
  reason,
  requestId,
});

const REASONS: Readonly<Record<ApiFailure['kind'], ToolReason>> = {
  signed_out: 'signed_out',
  account: 'signed_out',
  forbidden: 'not_allowed',
  not_found: 'gone',
  conflict: 'in_use',
  invalid: 'failed',
  too_broad: 'failed',
  unavailable: 'unreachable',
  // The API said yes, so the change may have been made.
  unreadable: 'unreachable',
  error: 'failed',
};

/** Why the API said no, as a plain reason. */
export function reasonOf(failure: ApiFailure): Refused {
  if (failure.kind === 'unavailable' && failure.reason === 'auth') {
    // Turned away before anything was done.
    return refused('failed');
  }
  return refused(REASONS[failure.kind], failure.kind === 'error' ? failure.requestId : null);
}

/** A change that was made: the page is read again, and the server's log names it by id only. */
export function changed(event: string, id: string): void {
  revalidatePath('/admin/settings/outside-tools');
  console.info(`Outside tools: ${event} (${id}).`);
}
