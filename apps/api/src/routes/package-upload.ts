import { type ZodType } from 'zod';
import { CourseParams, type ErrorCode, ItemParams, ModuleParams } from '@open-lms/contracts';
import { type Database } from '@open-lms/db';
import { type Api, type RouteInput } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { contentOff } from '../scorm/off.js';
import { type Launchable } from '../scorm/package/import.js';
import { type ObjectStore } from '../storage/object-store.js';
import { type PackageRow, type PackageUpload, takeIn } from './package-import.js';
import { assertPlace, modulesNow, type Place } from './package-place.js';

const ERRORS: ErrorCode[] = [
  'not_found',
  'conflict',
  'payload_too_large',
  'package_refused',
  'content_unavailable',
  'storage_unavailable',
];

/** What all three routes of a kind have in common. */
const uploadRoute = { access: 'courses.manage', rawBody: 'application/zip', status: 201 } as const;

type Sent = Pick<
  RouteInput<'courses.manage', unknown, unknown, unknown>,
  'principal' | 'requestId' | 'raw' | 'log'
>;
type Receive<R> = (sent: Sent, place: Place) => Promise<R>;

/** Takes one upload in, once there is somewhere for it to go. */
function receiver<L extends Launchable, R extends PackageRow, S>(
  db: () => Database,
  store: ObjectStore | undefined,
  upload: PackageUpload<L, R, S>,
): Receive<R> {
  return async ({ principal, requestId, raw, log }, place) => {
    if (!store) {
      throw contentOff(upload.label);
    }
    await assertPlace(db(), principal.organisationId, place);
    const target = { ...place, store, actor: actorOf(principal, requestId), log };
    return takeIn(upload, db(), target, raw);
  };
}

// The database writes ids in lower case, and here they are compared as text.
const lower = (id: string): string => id.toLowerCase();

interface ItemRoute<P> {
  method: 'post' | 'put';
  path: string;
  params: ZodType<P>;
  placeOf: (params: P) => Place;
  errors: ErrorCode[];
}

/** One of the two ways into a course made of modules. */
function registerItemUpload<L extends Launchable, R extends PackageRow, S, P>(
  api: Api,
  db: () => Database,
  { kind, itemShape, toShape }: PackageUpload<L, R, S>,
  receive: Receive<R>,
  { method, path, params, placeOf, errors }: ItemRoute<P>,
): void {
  api.route({
    ...uploadRoute,
    method,
    path: `${path}/${kind}-package`,
    params,
    response: itemShape,
    errors,
    handler: async (sent) => {
      const place = placeOf(sent.params);
      const row = await receive(sent, place);
      const course = await modulesNow(db(), sent.principal.organisationId, place.courseId);
      // The only item of a course without modules has the course's own id.
      return { itemId: row.itemId ?? course.courseId, package: toShape(row), course };
    },
  });
}

/**
 * Uploads a package: the first of a course or an item, one that takes the place of the last, or a
 * new item. People in the middle of an attempt finish it on the package they started with.
 */
export function registerPackageUpload<L extends Launchable, R extends PackageRow, S>(
  api: Api,
  db: () => Database,
  store: ObjectStore | undefined,
  upload: PackageUpload<L, R, S>,
): void {
  const { kind, shape, toShape } = upload;
  const receive = receiver(db, store, upload);
  api.route({
    ...uploadRoute,
    method: 'put',
    path: `/courses/:courseId/${kind}-package`,
    params: CourseParams,
    response: shape,
    errors: ERRORS,
    handler: async (sent) => toShape(await receive(sent, sent.params)),
  });
  registerItemUpload(api, db, upload, receive, {
    method: 'post',
    path: '/courses/:courseId/modules/:moduleId',
    params: ModuleParams,
    errors: [...ERRORS, 'module_full', 'course_full'],
    placeOf: ({ courseId, moduleId }) => ({
      courseId: lower(courseId),
      target: { moduleId: lower(moduleId) },
    }),
  });
  registerItemUpload(api, db, upload, receive, {
    method: 'put',
    path: '/courses/:courseId/items/:itemId',
    params: ItemParams,
    errors: ERRORS,
    placeOf: ({ courseId, itemId }) => ({
      courseId: lower(courseId),
      target: { itemId: lower(itemId) },
    }),
  });
}
