import 'server-only';
import {
  CancelledVideoUpload,
  Course,
  CourseParams,
  CreateVideoUploadBody,
  VideoUpload,
  VideoUploadList,
  VideoUploadParams,
} from '@open-lms/contracts';
import { callApi, type ApiCallContext, type ApiResult } from './call';

// Completing joins the parts and reads the file back, which takes a while for a big one.
const COMPLETE_TIMEOUT_MS = 120_000;
const INVALID = 400;

const invalid = {
  ok: false,
  failure: { code: 'validation_failed', status: INVALID, requestId: null },
} as const;

/** Starts an upload. The API refuses a file over the install's limit here, before any byte. */
export async function startVideoUpload(
  courseId: string,
  input: unknown,
  context?: ApiCallContext,
): Promise<ApiResult<VideoUpload>> {
  const params = CourseParams.safeParse({ courseId });
  const body = CreateVideoUploadBody.safeParse(input);
  if (!params.success || !body.success) {
    return invalid;
  }
  const path = `/courses/${params.data.courseId}/video-uploads`;
  return callApi({ method: 'POST', path, body: body.data, shape: VideoUpload }, context);
}

/** Every upload still open for a course. */
export async function listVideoUploads(
  courseId: string,
  context?: ApiCallContext,
): Promise<ApiResult<VideoUploadList>> {
  const params = CourseParams.safeParse({ courseId });
  if (!params.success) {
    return invalid;
  }
  const path = `/courses/${params.data.courseId}/video-uploads`;
  return callApi({ method: 'GET', path, shape: VideoUploadList }, context);
}

async function onUpload<T>(
  uploadId: string,
  run: (path: string) => Promise<ApiResult<T>>,
): Promise<ApiResult<T>> {
  const params = VideoUploadParams.safeParse({ uploadId });
  return params.success ? run(`/video-uploads/${params.data.uploadId}`) : invalid;
}

export const readVideoUpload = (id: string, context?: ApiCallContext) =>
  onUpload(id, (path) => callApi({ method: 'GET', path, shape: VideoUpload }, context));

export const cancelVideoUpload = (id: string, context?: ApiCallContext) =>
  onUpload(id, (path) => callApi({ method: 'DELETE', path, shape: CancelledVideoUpload }, context));

/** Makes the file the course's video. Asking again after a lost answer is safe. */
export const completeVideoUpload = (id: string, context?: ApiCallContext) =>
  onUpload(id, (path) =>
    callApi(
      {
        method: 'POST',
        path: `${path}/complete`,
        shape: Course,
        timeoutMs: COMPLETE_TIMEOUT_MS,
      },
      context,
    ),
  );
