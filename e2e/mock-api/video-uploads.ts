// The video upload routes of the mock API: the same paths, statuses and error codes as the real
// one, with small parts so that a small file has many. It keeps no bytes, only how many came.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ErrorCode, VideoUpload } from '@open-lms/contracts';
import { courseNow } from './admin-courses.ts';
import { isDivided } from './admin-modules.ts';
import type { Answer } from './answers.ts';
import { permissionsNow, personaFailure, readJson, send, whoCalls } from './people.ts';
import { PART_BYTES } from './video-part-size.ts';

export const UPLOADED_SECONDS = 754;

/** What a test can make the upload routes do for one token (see helpers/uploads-api.ts). */
export type UploadsControl =
  /** Parts are answered until this many are there; the rest wait until `null` lets them go. */
  | { op: 'hold'; after: number | null }
  | { op: 'fail'; mode: 'down' | 'storage' | 'signed_out' | null }
  | { op: 'limit'; bytes: number }
  | { op: 'unreadable' }
  | { op: 'expire' };

export interface PartSeen {
  part: number;
  bytes: number;
}
interface State {
  uploads: VideoUpload[];
  hold: number | null;
  failure: Extract<UploadsControl, { op: 'fail' }>['mode'];
  limit: number;
  unreadable: boolean;
  /** Every part that arrived whole, in order. */
  seen: PartSeen[];
}

const CONTROL_PATH = '/__uploads/control';
const LOG_PATH = '/__uploads/log';
const ONE = /^\/video-uploads\/([^/]+)(?:\/(complete|parts\/(\d+)))?$/;
const OF_COURSE = /^\/courses\/([^/]+)\/video-uploads$/;
const DAY_MS = 86_400_000;
const LOOK_AGAIN_MS = 50;
const NO_LIMIT = Number.MAX_SAFE_INTEGER;
const states = new Map<string, State>();

const STATUS = {
  forbidden: 403,
  not_found: 404,
  validation_failed: 400,
  unauthenticated: 401,
  conflict: 409,
  payload_too_large: 413,
  unsupported_video: 415,
  video_unreadable: 422,
  storage_unavailable: 503,
} as const satisfies Partial<Record<ErrorCode, number>>;
const no = (code: keyof typeof STATUS): Answer => personaFailure({ status: STATUS[code], code });
const ok = (body: unknown, status = 200): Answer => ({ status, body });

function stateFor(token: string): State {
  const known = states.get(token);
  if (known) {
    return known;
  }
  const fresh: State = {
    uploads: [],
    hold: null,
    failure: null,
    limit: NO_LIMIT,
    unreadable: false,
    seen: [],
  };
  states.set(token, fresh);
  return fresh;
}

const inADay = (): string => new Date(Date.now() + DAY_MS).toISOString();

function start(state: State, courseId: string, body: Partial<VideoUpload>): Answer {
  const { fileName = '', byteSize = 0 } = body;
  if (byteSize > state.limit) {
    return no('payload_too_large');
  }
  const upload: VideoUpload = {
    uploadId: randomUUID(),
    courseId,
    fileName,
    byteSize,
    partSize: PART_BYTES,
    partCount: Math.ceil(byteSize / PART_BYTES),
    receivedParts: [],
    state: 'uploading',
    expiresAt: inADay(),
  };
  state.uploads.push(upload);
  return ok(upload, 201);
}

/** Waits while a test holds the parts back. False when the browser gave up meanwhile. */
async function released(req: IncomingMessage, state: State, upload: VideoUpload): Promise<boolean> {
  while (state.hold !== null && upload.receivedParts.length >= state.hold) {
    if (req.socket.destroyed) {
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS));
  }
  return !req.socket.destroyed;
}

async function takePart(
  req: IncomingMessage,
  state: State,
  upload: VideoUpload,
  part: number,
): Promise<Answer | null> {
  const expected = Math.min(PART_BYTES, upload.byteSize - (part - 1) * PART_BYTES);
  // The real API needs the exact length before it opens the part in its store.
  const announced = Number(req.headers['content-length']);
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  const body = Buffer.concat(chunks);
  if (announced !== expected || body.length !== expected) {
    return no('validation_failed');
  }
  if (part === 1 && body.toString('latin1', 4, 8) !== 'ftyp') {
    state.uploads = state.uploads.filter((other) => other !== upload);
    return no('unsupported_video');
  }
  if (!(await released(req, state, upload))) {
    return null;
  }
  state.seen.push({ part, bytes: body.length });
  upload.receivedParts = [...new Set([...upload.receivedParts, part])].sort((a, b) => a - b);
  upload.expiresAt = inADay();
  return ok({ partNumber: part, byteSize: body.length });
}

function complete(token: string, state: State, upload: VideoUpload): Answer {
  const course = courseNow(token, upload.courseId);
  if (!course) {
    return no('not_found');
  }
  const isWhole = upload.receivedParts.length === upload.partCount;
  if (!isWhole || isDivided(token, course.id)) {
    return no('conflict');
  }
  state.uploads = state.uploads.filter((other) => other !== upload);
  if (state.unreadable) {
    return no('video_unreadable');
  }
  course.content = {
    kind: 'video',
    url: null,
    file: {
      videoId: randomUUID(),
      fileName: upload.fileName,
      byteSize: upload.byteSize,
      contentType: 'video/mp4',
      durationSeconds: UPLOADED_SECONDS,
      uploadedAt: new Date().toISOString(),
    },
    durationSeconds: UPLOADED_SECONDS,
    completionPercent: course.content?.kind === 'video' ? course.content.completionPercent : 90,
  };
  return ok(course);
}

async function answerOne(
  req: IncomingMessage,
  token: string,
  state: State,
  [, uploadId, verb, part]: readonly (string | undefined)[],
): Promise<Answer | null> {
  const upload = state.uploads.find((candidate) => candidate.uploadId === uploadId);
  if (!upload) {
    return no('not_found');
  }
  if (part !== undefined) {
    return takePart(req, state, upload, Number(part));
  }
  if (verb === 'complete') {
    return complete(token, state, upload);
  }
  if (req.method === 'DELETE') {
    state.uploads = state.uploads.filter((other) => other !== upload);
    return ok({ uploadId });
  }
  return ok(upload);
}

async function answerCourse(
  req: IncomingMessage,
  token: string,
  state: State,
  courseId: string,
): Promise<Answer> {
  if (!courseNow(token, courseId)) {
    return no('not_found');
  }
  if (req.method !== 'POST') {
    return ok({ items: state.uploads.filter((upload) => upload.courseId === courseId) });
  }
  return isDivided(token, courseId)
    ? no('conflict')
    : start(state, courseId, (await readJson(req)) as Partial<VideoUpload>);
}

const FAILED = { storage: 'storage_unavailable', signed_out: 'unauthenticated' } as const;

async function answer(req: IncomingMessage, url: URL): Promise<Answer | null> {
  const caller = whoCalls(req);
  if ('status' in caller) {
    return personaFailure(caller);
  }
  const { token } = caller;
  const state = stateFor(token);
  if (state.failure !== null) {
    return state.failure === 'down' ? null : no(FAILED[state.failure]);
  }
  if (!permissionsNow(token).includes('courses.manage')) {
    return no('forbidden');
  }
  const one = ONE.exec(url.pathname);
  return one
    ? answerOne(req, token, state, one)
    : answerCourse(req, token, state, OF_COURSE.exec(url.pathname)?.[1] ?? '');
}

function control(state: State, command: UploadsControl): void {
  switch (command.op) {
    case 'hold':
      state.hold = command.after;
      break;
    case 'fail':
      state.failure = command.mode;
      break;
    case 'limit':
      state.limit = command.bytes;
      break;
    case 'unreadable':
      state.unreadable = true;
      break;
    case 'expire':
      state.uploads = [];
  }
}

export const isUploadsPath = (pathname: string): boolean =>
  /^\/(__uploads|video-uploads)(\/|$)/.test(pathname) || OF_COURSE.test(pathname);

/** Answers one upload request, or one of a test's control requests. */
export async function answerUploads(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const state = stateFor(url.searchParams.get('token') ?? '');
  if (url.pathname === LOG_PATH) {
    send(res, ok({ seen: state.seen }));
    return;
  }
  if (url.pathname === CONTROL_PATH) {
    control(state, (await readJson(req)) as UploadsControl);
    send(res, ok({ status: 'ok' }));
    return;
  }
  // A browser that goes away in the middle of a part is a case to serve, not a crash.
  const result = await answer(req, url).catch(() => null);
  if (result === null) {
    req.socket.destroy();
  } else {
    send(res, result);
  }
}
