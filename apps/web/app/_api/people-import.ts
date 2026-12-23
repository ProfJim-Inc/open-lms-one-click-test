import 'server-only';
import {
  IMPORT_LIMITS,
  IMPORT_MEDIA_TYPE,
  ImportCheckResponse,
  ImportResponse,
} from '@open-lms/contracts';
import { callApi, type ApiCall, type ApiCallContext, type ApiResult } from './call';

const WHOLE = /^\d{1,15}$/;
// The API reads the file, then writes everyone in it in one go.
const TIMEOUT_MS = 5 * 60 * 1000;

const refused = (code: 'validation_failed' | 'payload_too_large', status: number) =>
  ({ ok: false, failure: { code, status, requestId: null } }) as const;

/** Reads the file the browser sent, unless it says it is empty or larger than the API takes. */
async function forward<T>(
  call: Pick<ApiCall<T>, 'path' | 'query' | 'shape'>,
  request: Request,
  context?: ApiCallContext,
): Promise<ApiResult<T>> {
  const given = request.headers.get('content-length') ?? '';
  const length = WHOLE.test(given) ? Number(given) : 0;
  if (length === 0) {
    return refused('validation_failed', 400);
  }
  if (length > IMPORT_LIMITS.bytes) {
    return refused('payload_too_large', 413);
  }
  const file = { type: IMPORT_MEDIA_TYPE, bytes: await request.arrayBuffer() };
  return callApi({ ...call, method: 'POST', file, timeoutMs: TIMEOUT_MS }, context);
}

/** What an import of this file would do. Nothing is changed. */
export const forwardImportCheck = (request: Request, context?: ApiCallContext) =>
  forward({ path: '/people/import/check', shape: ImportCheckResponse }, request, context);

/** Adds the new people of the file. Lines that cannot be used are left out and counted. */
export const forwardImport = (request: Request, context?: ApiCallContext) =>
  forward(
    { path: '/people/import', query: { skipRefused: 'true' }, shape: ImportResponse },
    request,
    context,
  );
