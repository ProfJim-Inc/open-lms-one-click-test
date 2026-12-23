import {
  Course,
  CourseCategoryList,
  CourseList,
  CourseListQuery,
  CourseParams,
  CreateCourseBody,
  DeletedCourse,
  SECTION_COURSES,
  UpdateCourseBody,
} from '@open-lms/contracts';
import {
  createCourse,
  deleteCourse,
  findCourse,
  listCourseCategories,
  setPublished,
  updateCourse,
  type CourseChangeResult,
  type CourseRow,
  type Database,
  type PublishResult,
} from '@open-lms/db';
import { actorOf } from '../people/answer.js';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { type LtiContext } from '../lti/context.js';
import { describeCategories, describeCourse } from './course-answers.js';
import { changesOf, logThumbnail, noSuchTool, valuesOf } from './course-content.js';
import { coursePage } from './course-page.js';
import { noSuchCourse, notOpenable } from './course-shapes.js';

const ACCESS = 'courses.manage';
const ONE = '/courses/:courseId';

type Refusal = Exclude<CourseChangeResult['status'], 'updated' | 'not_found' | 'no_such_tool'>;
const REFUSED: Record<Refusal, string> = {
  kind_in_use: 'People have started this course, so its kind cannot change',
  not_launchable:
    'A published course needs content that can be opened, and a video needs its length',
  no_file: 'This course has no uploaded video to keep. Upload one or give an address.',
  has_modules: 'This course is made of modules, so its content is changed there',
};

export function refusedChange(status: Exclude<CourseChangeResult['status'], 'updated'>): ApiError {
  if (status === 'no_such_tool') {
    return noSuchTool();
  }
  return status === 'not_found' ? noSuchCourse() : new ApiError('conflict', REFUSED[status]);
}

function changed(result: PublishResult): CourseRow {
  if (result.status === 'updated') {
    return result.course;
  }
  if (result.status === 'not_openable') {
    throw notOpenable(result.item);
  }
  throw refusedChange(result.status);
}

function registerCreateAndList(api: Api, db: () => Database, lti: () => LtiContext): void {
  api.route({
    method: 'post',
    path: '/courses',
    access: ACCESS,
    body: CreateCourseBody,
    response: Course,
    status: 201,
    handler: async ({ principal, requestId, body, log }) => {
      if (body.content?.kind === 'video' && body.content.url === undefined) {
        throw new ApiError('conflict', REFUSED.no_file);
      }
      const course = await createCourse(db(), actorOf(principal, requestId), {
        title: body.title,
        description: body.description || null,
        category: body.category || null,
        content: body.content ? await valuesOf(db, principal, body.content, lti) : null,
        thumbnailUrl: body.thumbnailUrl ?? null,
      });
      if (!course) {
        throw noSuchTool();
      }
      if (course.thumbnailUrl !== null) {
        logThumbnail(log, course);
      }
      return describeCourse(db(), course);
    },
  });

  api.route({
    method: 'get',
    path: '/courses',
    access: ACCESS,
    query: CourseListQuery,
    response: CourseList,
    handler: ({ principal, query }) => coursePage(db(), principal.organisationId, query),
  });
}

function registerCategories(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: '/course-categories',
    access: ACCESS,
    response: CourseCategoryList,
    handler: async ({ principal: { organisationId } }) => {
      const found = await listCourseCategories(db(), organisationId, SECTION_COURSES);
      return { items: await describeCategories(db(), organisationId, found) };
    },
  });
}

function registerRead(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: ONE,
    access: ACCESS,
    params: CourseParams,
    response: Course,
    handler: async ({ principal, params }) => {
      const course = await findCourse(db(), principal.organisationId, params.courseId);
      if (!course) {
        throw noSuchCourse();
      }
      return describeCourse(db(), course);
    },
  });
}

function registerChange(api: Api, db: () => Database, lti: () => LtiContext): void {
  api.route({
    method: 'patch',
    path: ONE,
    access: ACCESS,
    params: CourseParams,
    body: UpdateCourseBody,
    response: Course,
    handler: async ({ principal, requestId, params, body, log }) => {
      const { content } = body;
      const changes = {
        ...changesOf(body),
        ...(content === undefined ? {} : { content: await valuesOf(db, principal, content, lti) }),
      };
      const actor = actorOf(principal, requestId);
      const course = changed(await updateCourse(db(), actor, params.courseId, changes));
      if (body.thumbnailUrl !== undefined) {
        logThumbnail(log, course);
      }
      return describeCourse(db(), course);
    },
  });
}

function registerPublishAndDelete(api: Api, db: () => Database): void {
  for (const [action, published] of [
    ['publish', true],
    ['unpublish', false],
  ] as const) {
    /** Unpublishing takes the course away from learners; what they did stays recorded. */
    api.route({
      method: 'post',
      path: `${ONE}/${action}`,
      access: ACCESS,
      params: CourseParams,
      response: Course,
      ...(published ? { errors: ['conflict', 'item_not_openable'] as const } : {}),
      handler: async ({ principal, params, requestId }) => {
        const actor = actorOf(principal, requestId);
        const result = await setPublished(db(), actor, params.courseId, published);
        return describeCourse(db(), changed(result));
      },
    });
  }

  api.route({
    method: 'delete',
    path: ONE,
    access: ACCESS,
    params: CourseParams,
    response: DeletedCourse,
    handler: async ({ principal, params, requestId }) => {
      const result = await deleteCourse(db(), actorOf(principal, requestId), params.courseId);
      if (result === 'not_found') {
        throw noSuchCourse();
      }
      if (result === 'has_enrolments') {
        throw new ApiError('conflict', 'People are enrolled in this course. Unpublish it instead.');
      }
      return { id: params.courseId };
    },
  });
}

export function registerCourseRoutes(api: Api, db: () => Database, lti: () => LtiContext): void {
  registerCreateAndList(api, db, lti);
  registerCategories(api, db);
  registerRead(api, db);
  registerChange(api, db, lti);
  registerPublishAndDelete(api, db);
}
