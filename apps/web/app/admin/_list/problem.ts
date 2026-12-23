import type { ApiFailure } from '../../_api/admin-call';

export type ListProblem =
  /** Signed out, or the account changed, since the page was opened. */
  | { kind: 'session' }
  | { kind: 'forbidden' }
  /** The API refused the search or a filter. */
  | { kind: 'search' }
  | { kind: 'unavailable'; reason: 'auth' | 'network' }
  | { kind: 'error'; requestId: string | null };

const CURSOR_PATH = 'query.cursor';

/** Why a read gave no data, as the few problems the screens have words for. */
export function problemOf(failure: ApiFailure): ListProblem {
  switch (failure.kind) {
    case 'signed_out':
    case 'account':
      return { kind: 'session' };
    case 'forbidden':
      return { kind: 'forbidden' };
    case 'invalid':
      return { kind: 'search' };
    case 'unavailable':
      return { kind: 'unavailable', reason: failure.reason };
    case 'error':
    case 'unreadable':
      return { kind: 'error', requestId: failure.requestId };
    default:
      return { kind: 'error', requestId: null };
  }
}

/**
 * The API refused only the page position. A page link can go stale (the row it started after
 * went away); the first page never does, so the list starts again there.
 */
export const onlyTheCursor = (failure: ApiFailure, after: string | null): boolean =>
  failure.kind === 'invalid' &&
  after !== null &&
  failure.paths.length > 0 &&
  failure.paths.every((path) => path === CURSOR_PATH);

export type ProblemAction = 'retry' | 'clear';

export interface ProblemCopy {
  title: string;
  body: string;
  action: ProblemAction;
}

const RETRY: ProblemAction = 'retry';

/** `rows` names what the list holds, in the plural, as "people" or "groups". */
function problems(rows: string): Readonly<Record<string, ProblemCopy>> {
  return {
    session: {
      title: 'Your sign-in has changed',
      body: 'You were signed out, or your account changed, while this page was open. Try again to see where you stand.',
      action: RETRY,
    },
    forbidden: {
      title: `You can no longer see ${rows}`,
      body: 'Your access changed while this page was open. Ask an administrator if you need it back.',
      action: RETRY,
    },
    search: {
      title: 'This search could not be run',
      body: 'Clear the search and filters, then try again.',
      action: 'clear',
    },
    auth: {
      title: 'The sign-in server is not answering',
      body: 'We could not check who you are just now. Nothing is lost. Wait a minute, then try again.',
      action: RETRY,
    },
    network: {
      title: 'We could not reach the server',
      body: `The ${rows} could not be loaded. Nothing is lost. Check your connection, then try again.`,
      action: RETRY,
    },
    error: {
      title: 'Something went wrong',
      body: 'Try again. If it keeps happening, tell support what you were doing and when.',
      action: RETRY,
    },
    error_with_reference: {
      title: 'Something went wrong',
      body: 'Try again. If it keeps happening, give this reference to support so they can find what happened.',
      action: RETRY,
    },
  };
}

function problemKey(problem: ListProblem): string {
  if (problem.kind === 'unavailable') {
    return problem.reason;
  }
  return problem.kind === 'error' && problem.requestId !== null
    ? 'error_with_reference'
    : problem.kind;
}

/** The words for a list, or one of its rows, that could not be loaded. */
export function problemCopy(problem: ListProblem, rows: string): ProblemCopy {
  const all = problems(rows);
  return all[problemKey(problem)] ?? (all.error as ProblemCopy);
}
