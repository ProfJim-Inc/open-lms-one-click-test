import { type ErrorCode, type ErrorDetail } from '@open-lms/contracts';

const STATUS: Record<ErrorCode, number> = {
  unauthenticated: 401,
  forbidden: 403,
  not_registered: 403,
  email_not_verified: 403,
  deactivated: 403,
  not_found: 404,
  validation_failed: 400,
  bad_json: 400,
  payload_too_large: 413,
  query_too_broad: 400,
  conflict: 409,
  modules_changed: 409,
  module_full: 409,
  course_full: 409,
  item_not_openable: 409,
  library_item_unavailable: 409,
  notice_outdated: 409,
  not_enrolled: 403,
  course_not_published: 409,
  launch_superseded: 409,
  precondition_failed: 412,
  package_refused: 422,
  content_unavailable: 503,
  too_many_requests: 429,
  launch_unavailable: 409,
  storage_unavailable: 503,
  unsupported_video: 415,
  video_unreadable: 422,
  playback_expired: 403,
  auth_unavailable: 503,
  provider_unavailable: 502,
  lti_unavailable: 503,
  internal: 500,
};

/** An error the caller is told about. Anything else thrown is answered as `internal`. */
export class ApiError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorDetail[],
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.status = STATUS[code];
  }
}

interface Described {
  code?: unknown;
  constraint?: unknown;
  severity?: unknown;
}

// Drizzle's message for a failed query holds the SQL and every value in it.
const isFailedQuery = (err: Error): boolean => 'query' in err && 'params' in err;

// A Postgres message can quote the value it refused, so only its code and constraint are kept.
function describeDatabaseError(err: Error): string {
  const { code, constraint } = err as Described;
  const parts = [typeof code === 'string' ? code : err.name];
  if (typeof constraint === 'string') {
    parts.push(constraint);
  }
  return parts.join(' ');
}

function describeOne(err: unknown, underQuery: boolean): string {
  if (!(err instanceof Error)) {
    return String(err);
  }
  if (isFailedQuery(err)) {
    return 'database query failed';
  }
  const { code, severity } = err as Described;
  if (underQuery || typeof severity === 'string') {
    return describeDatabaseError(err);
  }
  return typeof code === 'string' ? `${err.message} (${code})` : err.message;
}

/**
 * Why something failed, for the log: the error and what caused it, in one line. The real reason
 * (connection refused, a constraint) is usually the cause, not the error on top.
 */
export function reasonOf(err: unknown): string {
  const reasons: string[] = [];
  let current = err;
  let underQuery = false;
  while (current !== undefined && current !== null && reasons.length < 5) {
    reasons.push(describeOne(current, underQuery));
    underQuery ||= current instanceof Error && isFailedQuery(current);
    current = current instanceof Error ? current.cause : undefined;
  }
  return reasons.join(' <- ');
}

/** Where it failed, without the message line (which can hold values that must not be logged). */
export function framesOf(err: unknown): string | undefined {
  const lines = err instanceof Error ? (err.stack?.split('\n') ?? []) : [];
  const frames = lines.filter((line) => line.trimStart().startsWith('at '));
  return frames.length > 0 ? frames.slice(0, 8).join('\n') : undefined;
}

/** What a log line says about a failure: the reason and, for a fault of ours, where it happened. */
export function failureFields(known: ApiError): { error?: string; stack?: string } {
  if (known.cause === undefined) {
    return {};
  }
  const stack = known.status >= 500 ? framesOf(known.cause) : undefined;
  return { error: reasonOf(known.cause), ...(stack ? { stack } : {}) };
}
