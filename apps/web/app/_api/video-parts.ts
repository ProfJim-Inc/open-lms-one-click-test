import 'server-only';
import { VIDEO_PART_BYTES, VideoPartParams, VideoPartReceived } from '@open-lms/contracts';
import { readAnswer, type ApiCallContext, type ApiFailure, type ApiResult } from './call';
import { putStream } from './put-stream';
import { contextOfStream } from './stream-context';

const WHOLE = /^\d{1,10}$/;
const TOO_LARGE = 413;

const failed = (code: ApiFailure['code'], status: number) =>
  ({ ok: false, failure: { code, status, requestId: null } }) as const;

/** The length the browser announced, when it is one a part can have. */
function lengthOf(request: Request): number | null {
  const given = request.headers.get('content-length') ?? '';
  const length = WHOLE.test(given) ? Number(given) : 0;
  return length > 0 && length <= VIDEO_PART_BYTES ? length : null;
}

const withoutToken = (renewalPending = false) =>
  renewalPending ? failed('auth_unavailable', 503) : failed('unauthenticated', 401);

/**
 * Passes one part of a video on to the API as it arrives. The body is handed over as a stream and
 * never read here, so an upload costs this server no more than its socket buffers. A browser that
 * goes away ends the call to the API too.
 */
export async function forwardPart(
  request: Request,
  given: { uploadId: string; partNumber: string },
  context?: ApiCallContext,
): Promise<ApiResult<VideoPartReceived>> {
  const params = VideoPartParams.safeParse(given);
  const length = lengthOf(request);
  if (!params.success || length === null || request.body === null) {
    return failed('validation_failed', 400);
  }
  const { token, renewalPending, baseUrl } = context ?? (await contextOfStream());
  if (token === null) {
    return withoutToken(renewalPending);
  }
  if (baseUrl === null) {
    console.error('API_BASE_URL is not set, so the web app cannot reach the API.');
    return failed('unexpected', 0);
  }
  const { uploadId, partNumber } = params.data;
  const url = `${baseUrl}/video-uploads/${uploadId}/parts/${partNumber}`;
  const headers = {
    authorization: `Bearer ${token}`,
    accept: 'application/json',
    'content-type': 'application/octet-stream',
    'content-length': String(length),
  };
  try {
    const { body, signal } = request;
    const answer = await putStream({ url, method: 'PUT', headers, body, signal });
    // Also when a proxy says it with a page of its own: trying again would never help.
    return answer.status === TOO_LARGE
      ? failed('payload_too_large', TOO_LARGE)
      : await readAnswer(answer, VideoPartReceived);
  } catch {
    return failed('unreachable', 0);
  }
}
