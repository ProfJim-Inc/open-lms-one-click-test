import {
  CancelledVideoUpload,
  Course,
  CourseParams,
  CreateVideoUploadBody,
  VideoPartParams,
  VideoPartReceived,
  VideoUpload,
  VideoUploadList,
  VideoUploadParams,
} from '@open-lms/contracts';
import { type Database, type UploadLimits } from '@open-lms/db';
import { type Principal } from '../auth/principal.js';
import { type Api } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { type MediaStore } from '../storage/media-store.js';
import { completeUpload } from '../videos/complete.js';
import {
  cancelUpload,
  listUploads,
  readUpload,
  receivePart,
  startUpload,
  type UploadContext,
} from '../videos/upload.js';

const ACCESS = 'courses.manage';
const ONE = '/video-uploads/:uploadId';

export interface VideoOptions {
  db: () => Database;
  /** Throws `storage_unavailable` when this install has no storage set up. */
  store: () => MediaStore;
  limits: UploadLimits;
}

type Caller = { principal: Principal; requestId: string };

const contextOf = (
  { db, store }: VideoOptions,
  { principal, requestId }: Caller,
): UploadContext => ({
  store: store(),
  db: db(),
  actor: actorOf(principal, requestId),
});

function registerForCourse(api: Api, options: VideoOptions): void {
  api.route({
    method: 'post',
    path: '/courses/:courseId/video-uploads',
    access: ACCESS,
    params: CourseParams,
    body: CreateVideoUploadBody,
    response: VideoUpload,
    status: 201,
    errors: ['not_found', 'conflict', 'payload_too_large', 'storage_unavailable'],
    handler: (input) =>
      startUpload(
        contextOf(options, input),
        { ...input.body, courseId: input.params.courseId },
        options.limits,
      ),
  });

  api.route({
    method: 'get',
    path: '/courses/:courseId/video-uploads',
    access: ACCESS,
    params: CourseParams,
    response: VideoUploadList,
    errors: ['not_found', 'storage_unavailable'],
    handler: (input) => listUploads(contextOf(options, input), input.params.courseId),
  });
}

function registerForUpload(api: Api, options: VideoOptions): void {
  api.route({
    method: 'get',
    path: ONE,
    access: ACCESS,
    params: VideoUploadParams,
    response: VideoUpload,
    errors: ['not_found', 'storage_unavailable'],
    handler: (input) => readUpload(contextOf(options, input), input.params.uploadId),
  });

  /** One part, as the raw body. It goes to storage as it arrives and is never held whole. */
  api.route({
    method: 'put',
    path: `${ONE}/parts/:partNumber`,
    access: ACCESS,
    params: VideoPartParams,
    response: VideoPartReceived,
    rawBody: 'application/octet-stream',
    errors: ['not_found', 'unsupported_video', 'storage_unavailable'],
    handler: (input) => receivePart(contextOf(options, input), input.params, input.raw),
  });

  api.route({
    method: 'post',
    path: `${ONE}/complete`,
    access: ACCESS,
    params: VideoUploadParams,
    response: Course,
    errors: ['not_found', 'conflict', 'video_unreadable', 'storage_unavailable'],
    handler: (input) => completeUpload(contextOf(options, input), input.params.uploadId),
  });

  api.route({
    method: 'delete',
    path: ONE,
    access: ACCESS,
    params: VideoUploadParams,
    response: CancelledVideoUpload,
    errors: ['not_found', 'conflict', 'storage_unavailable'],
    handler: (input) => cancelUpload(contextOf(options, input), input.params.uploadId),
  });
}

export function registerVideoUploadRoutes(api: Api, options: VideoOptions): void {
  registerForCourse(api, options);
  registerForUpload(api, options);
}
