// How the mock API answers: the real one's error shape and its status for each code.
import type { ErrorBody, ErrorCode, ErrorDetail } from '@open-lms/contracts';
import { readId, type Read } from './people-input.ts';
import { BROKEN_REQUEST_ID } from './personas.ts';

export interface Answer {
  status: number;
  body: unknown;
}

// Only the codes these routes answer with, so a new one elsewhere in the API breaks nothing here.
const STATUS = {
  forbidden: 403,
  deactivated: 403,
  not_found: 404,
  validation_failed: 400,
  bad_json: 400,
  conflict: 409,
  modules_changed: 409,
  library_item_unavailable: 409,
  too_many_requests: 429,
  auth_unavailable: 503,
  internal: 500,
} as const satisfies Partial<Record<ErrorCode, number>>;
export type SentCode = keyof typeof STATUS;

export function failure(code: SentCode, details?: ErrorDetail[]): Answer {
  const body: ErrorBody = {
    error: {
      code,
      message: `mock ${code}: this text must never reach the page`,
      ...(details ? { details } : {}),
      requestId: BROKEN_REQUEST_ID,
    },
  };
  return { status: STATUS[code], body };
}

export const invalid = (read: { details: ErrorDetail[] }): Answer =>
  failure('validation_failed', read.details);

export function withId(parts: string[], run: (id: string) => Answer): Answer {
  const id = readId(parts[0] ?? '');
  return id.ok ? run(id.value) : invalid(id);
}

export function withBody<T>(read: Read<T>, run: (value: T) => Answer): Answer {
  return read.ok ? run(read.value) : invalid(read);
}
