import type { Failure } from '../../_actions/outcome';
import { failureText } from '../../_copy/reasons';

export const BUSY = 'Another change was being made at that moment. Try again.';

/** Why a change to a path did not happen. `conflict` is worded per change. */
export const pathFailure = (failure: Failure, conflict: string = BUSY): string =>
  failure.kind === 'gone'
    ? 'This learning path no longer exists. It may have been deleted.'
    : failureText(failure, conflict);
