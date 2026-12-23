import type { ApiFailure, FailureCode } from '../../_api/call';
import type { Me, MeResult } from '../../_api/me';

export type LearnerStateKind =
  | 'signed_out'
  | 'not_registered'
  | 'email_not_verified'
  | 'deactivated'
  | 'auth_unavailable'
  | 'unreachable'
  | 'error'
  | 'not_configured';

/** Why the learner area cannot be shown, in a form that is safe to draw. */
export interface LearnerState {
  kind: LearnerStateKind;
  /** For `error` and `not_configured`: the reference to search the server log for. */
  requestId: string | null;
}

export type LearnerDecision = { kind: 'learner'; me: Me } | { kind: 'state'; state: LearnerState };

const state = (kind: LearnerStateKind, requestId: string | null = null): LearnerState => ({
  kind,
  requestId,
});

function refusal(result: Exclude<MeResult, { kind: 'ok' }>): LearnerState {
  switch (result.kind) {
    case 'unavailable':
      return state(result.reason === 'auth' ? 'auth_unavailable' : 'unreachable');
    case 'error':
      return state('error', result.requestId);
    case 'not_configured':
      return state('not_configured', result.reference);
    case 'forbidden':
      return state('error');
    default:
      return state(result.kind);
  }
}

/** Whether to draw the learner area: for anyone signed in and active, whatever their roles. */
export function decideLearner(result: MeResult): LearnerDecision {
  return result.kind === 'ok'
    ? { kind: 'learner', me: result.me }
    : { kind: 'state', state: refusal(result) };
}

const ACCOUNT_STATES: Partial<Record<FailureCode, LearnerStateKind>> = {
  unauthenticated: 'signed_out',
  not_registered: 'not_registered',
  email_not_verified: 'email_not_verified',
  deactivated: 'deactivated',
  auth_unavailable: 'auth_unavailable',
  unreachable: 'unreachable',
};

/** The state for an API call that failed for a reason about the person or the connection. */
export function stateOfFailure(failure: ApiFailure): LearnerState {
  const kind = Object.hasOwn(ACCOUNT_STATES, failure.code)
    ? ACCOUNT_STATES[failure.code]
    : undefined;
  return kind ? state(kind) : state('error', failure.requestId);
}
