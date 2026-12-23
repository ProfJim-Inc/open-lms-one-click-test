import 'server-only';
import {
  Cmi5Package,
  CourseParams,
  ItemParams,
  ModuleParams,
  ScormPackage,
  UploadedCmi5Item,
  UploadedScormItem,
} from '@open-lms/contracts';
import type { z } from 'zod';
import { readAnswer, type ApiCallContext, type ApiFailure, type ApiResult } from './call';
import { CourseModules } from './course-shape';
import { isPackageKind, MAX_PACKAGE_BYTES } from './package-kind';
import { putStream } from './put-stream';
import { contextOfStream } from './stream-context';

const WHOLE = /^\d{1,15}$/;
/** As long as the API itself waits for an upload. */
const HOUR_MS = 60 * 60 * 1000;
const SHAPES = { scorm: ScormPackage, cmi5: Cmi5Package } as const;
/** The page goes on from the course in the answer, so items of a newer type stay in it. */
const COURSE = { course: CourseModules } as const;
const PLACED_SHAPES = {
  scorm: UploadedScormItem.extend(COURSE),
  cmi5: UploadedCmi5Item.extend(COURSE),
} as const;

export type AddedPackage = ScormPackage | Cmi5Package;
export interface AddedItem {
  itemId: string;
  package: AddedPackage;
  course: CourseModules;
}

/** Where a package goes: a course that is one part, a module as a new item, or an item. */
export interface PackageTo {
  courseId: string;
  moduleId?: string;
  itemId?: string;
}

interface Target {
  path: string;
  method: 'PUT' | 'POST';
}

/** The API's address for it, or null when one of the ids is not an id. */
function targetOf(to: PackageTo): Target | null {
  if (to.moduleId !== undefined) {
    const params = ModuleParams.safeParse(to);
    return params.success
      ? {
          path: `/courses/${params.data.courseId}/modules/${params.data.moduleId}`,
          method: 'POST',
        }
      : null;
  }
  if (to.itemId !== undefined) {
    const params = ItemParams.safeParse(to);
    return params.success
      ? { path: `/courses/${params.data.courseId}/items/${params.data.itemId}`, method: 'PUT' }
      : null;
  }
  const params = CourseParams.safeParse(to);
  return params.success ? { path: `/courses/${params.data.courseId}`, method: 'PUT' } : null;
}

const failed = (code: ApiFailure['code'], status: number) =>
  ({ ok: false, failure: { code, status, requestId: null } }) as const;

const notSignedIn = (renewalPending = false) =>
  renewalPending ? failed('auth_unavailable', 503) : failed('unauthenticated', 401);

/** The size the browser announced, or why it cannot be a package. */
function lengthOf(request: Request): number | 'validation_failed' | 'payload_too_large' {
  const given = request.headers.get('content-length') ?? '';
  const length = WHOLE.test(given) ? Number(given) : 0;
  if (length === 0) {
    return 'validation_failed';
  }
  return length > MAX_PACKAGE_BYTES ? 'payload_too_large' : length;
}

const headersOf = (token: string, length: number) => ({
  authorization: `Bearer ${token}`,
  accept: 'application/json',
  'content-type': 'application/zip',
  'content-length': String(length),
});

/**
 * Passes a package on to the API as it arrives, and waits while the API unpacks it. A browser
 * that goes away before the last byte ends the call to the API too.
 */
async function forward<T>(
  request: Request,
  { path, method }: Target,
  shape: z.ZodType<T>,
  context?: ApiCallContext,
): Promise<ApiResult<T>> {
  const length = lengthOf(request);
  if (typeof length === 'string') {
    return failed(length, length === 'payload_too_large' ? 413 : 400);
  }
  const { token, renewalPending, baseUrl } = context ?? (await contextOfStream());
  if (token === null) {
    return notSignedIn(renewalPending);
  }
  if (baseUrl === null || request.body === null) {
    console.error('API_BASE_URL is not set, so the web app cannot reach the API.');
    return failed('unexpected', 0);
  }
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(HOUR_MS)]);
  const url = `${baseUrl}${path}`;
  const headers = headersOf(token, length);
  try {
    const answer = await putStream({ url, method, headers, body: request.body, signal });
    return await readAnswer<T>(answer, shape);
  } catch {
    return failed('unreachable', 0);
  }
}

type Given = PackageTo & { kind: string };

const REFUSED = failed('validation_failed', 400);

/** A package for a course that is one part. */
export async function forwardPackage(
  request: Request,
  given: Given,
  context?: ApiCallContext,
): Promise<ApiResult<AddedPackage>> {
  const { courseId, kind } = given;
  const target = targetOf({ courseId });
  if (!target || !isPackageKind(kind) || request.body === null) {
    return REFUSED;
  }
  const to = { ...target, path: `${target.path}/${kind}-package` };
  return forward<AddedPackage>(request, to, SHAPES[kind], context);
}

/** A package for a place in a course: a module gets a new item, an item a new version. */
export async function forwardItemPackage(
  request: Request,
  given: Given,
  context?: ApiCallContext,
): Promise<ApiResult<AddedItem>> {
  const target = targetOf(given);
  const { kind } = given;
  if (!target || !isPackageKind(kind) || request.body === null) {
    return REFUSED;
  }
  const to = { ...target, path: `${target.path}/${kind}-package` };
  return forward<AddedItem>(request, to, PLACED_SHAPES[kind], context);
}
