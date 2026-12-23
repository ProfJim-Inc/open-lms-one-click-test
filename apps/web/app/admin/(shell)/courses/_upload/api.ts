import { VideoUpload, type CreateVideoUploadBody } from '@open-lms/contracts';
import { z } from 'zod';
import { Course } from '../../../../_api/course-shape';
import { putFile } from './put-file';

/** One of the API's codes, or `unreachable`, `unexpected`, `blocked`, `over_limit` or `file_unreadable`. */
export type Answer<T> = { ok: true; data: T } | { ok: false; code: string };

export interface UploadApi {
  read: (uploadId: string) => Promise<Answer<VideoUpload>>;
  complete: (uploadId: string) => Promise<Answer<Course>>;
  /** Sends one part. `onSent` hears how many of its bytes have left so far. */
  send: (
    part: PartToSend,
    onSent: (bytes: number) => void,
    signal: AbortSignal,
  ) => Promise<Answer<null>>;
}

export interface PartToSend {
  uploadId: string;
  partNumber: number;
  bytes: Blob;
}

const ROOT = '/admin-api';
const uploadPath = (id: string): string => `${ROOT}/video-uploads/${encodeURIComponent(id)}`;
const coursePath = (id: string): string =>
  `${ROOT}/courses/${encodeURIComponent(id)}/video-uploads`;

const Refusal = z.object({ error: z.object({ code: z.string() }) });
const UNREACHABLE = { ok: false, code: 'unreachable' } as const;

const TOO_LARGE = 413;

// A proxy says these about the moment and not about the call.
const FOR_NOW = new Set([408, 429]);

/** "Blocked" is a refusal that the LMS did not write: a firewall or a proxy in front of it did. */
function codeOf(status: number, json: unknown): string {
  const refusal = Refusal.safeParse(json);
  if (refusal.success) {
    return refusal.data.error.code;
  }
  return status >= 400 && status < 500 && !FOR_NOW.has(status) ? 'blocked' : 'unexpected';
}

async function call<T>(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  shape: z.ZodType<T>,
  body?: unknown,
): Promise<Answer<T>> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      cache: 'no-store',
      ...(body === undefined
        ? {}
        : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
    });
  } catch {
    return UNREACHABLE;
  }
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    return { ok: false, code: codeOf(response.status, json) };
  }
  const data = shape.safeParse(json);
  return data.success ? { ok: true, data: data.data } : { ok: false, code: 'unexpected' };
}

export const startUpload = (
  courseId: string,
  body: CreateVideoUploadBody,
): Promise<Answer<VideoUpload>> => call('POST', coursePath(courseId), VideoUpload, body);

export const cancelUpload = (uploadId: string): Promise<Answer<unknown>> =>
  call('DELETE', uploadPath(uploadId), z.unknown());

const send: UploadApi['send'] = async ({ uploadId, partNumber, bytes }, onSent, signal) => {
  const url = `${uploadPath(uploadId)}/parts/${partNumber}`;
  const end = await putFile({ url, type: 'application/octet-stream', bytes }, onSent, signal);
  if (end.kind !== 'answered') {
    return end.kind === 'lost' ? UNREACHABLE : { ok: false, code: end.kind };
  }
  if (end.good) {
    return { ok: true, data: null };
  }
  // The LMS takes a part of any video it let start, so this is a limit of a proxy in front of it.
  return {
    ok: false,
    code: end.status === TOO_LARGE ? 'over_limit' : codeOf(end.status, end.json),
  };
};

export const browserApi: UploadApi = {
  read: (id) => call('GET', uploadPath(id), VideoUpload),
  complete: (id) => call('POST', `${uploadPath(id)}/complete`, Course),
  send,
};
