import { CourseParams, ItemLaunchResponse, ItemParams, LaunchResponse } from '@open-lms/contracts';
import {
  type Alongside,
  type CourseKindName,
  type Database,
  launchCourse,
  launchItem,
  type LaunchRequest,
  type LaunchResult,
  OPENED_ITEM_KINDS,
} from '@open-lms/db';
import { cmi5Launch } from '../cmi5/launch.js';
import { type Api } from '../http/route.js';
import { type LtiContext } from '../lti/context.js';
import { startLti } from '../lti/open-launch.js';
import { type ScormContent, scormLaunch } from '../scorm/launch.js';
import { noSuchCourse } from './course-shapes.js';
import { launchAnswer } from './launch-answer.js';
import { REFUSED } from './learning-refusals.js';

// A coach or roleplay opens through its own launch, which hands it the learner's context.
const PLAYED_KINDS: readonly CourseKindName[] = [...OPENED_ITEM_KINDS, 'lti'];

interface Servers {
  db: () => Database;
  lti: () => LtiContext;
  scorm?: ScormContent;
}

/** Runs a launch with what its kind of content needs, and says what to open. */
async function launched(
  servers: Servers,
  request: LaunchRequest,
  launch: (alongside: Alongside) => Promise<LaunchResult>,
): Promise<ItemLaunchResponse> {
  const scorm = scormLaunch(servers.scorm);
  const cmi5 = cmi5Launch(servers.scorm, request.userId);
  const result = await launch(async (tx, started) => {
    // Refused before anything is kept: without the LTI settings the course must not count as begun.
    if (started.course.kind === 'lti') {
      servers.lti();
    }
    await scorm.open(tx, started);
    await cmi5.open(tx, started);
  });
  if (result.status !== 'launched') {
    throw result.status === 'not_found' ? noSuchCourse() : REFUSED[result.status]();
  }
  const answer = await launchAnswer(servers.db(), request, result);
  if (!answer) {
    throw REFUSED.changed();
  }
  const learner = { organisationId: request.organisationId, id: request.userId };
  const start =
    result.course.kind === 'lti' ? await startLti(servers.lti(), learner, result) : undefined;
  return {
    ...(start && { lti: start }),
    ...answer,
    scorm: scorm.opened(),
    cmi5: cmi5.opened(),
  };
}

export function registerLaunch(
  api: Api,
  db: () => Database,
  lti: () => LtiContext,
  scorm?: ScormContent,
): void {
  const servers = { db, lti, scorm };

  /** Starts my attempt at a course or carries on with it, and says what to open. */
  api.route({
    method: 'post',
    path: '/me/courses/:courseId/launch',
    access: 'signed-in',
    params: CourseParams,
    response: LaunchResponse,
    handler: async ({ principal, params }) => {
      const { organisationId, id: userId } = principal;
      const request = { organisationId, userId, ...params, kinds: PLAYED_KINDS };
      const { item: _item, ...answer } = await launched(servers, request, (alongside) =>
        launchCourse(db(), request, alongside),
      );
      return answer;
    },
  });

  /** The same for one item of a course made of modules. */
  api.route({
    method: 'post',
    path: '/me/courses/:courseId/items/:itemId/launch',
    access: 'signed-in',
    params: ItemParams,
    response: ItemLaunchResponse,
    handler: ({ principal, params }) => {
      const { organisationId, id: userId } = principal;
      const request = { organisationId, userId, ...params, kinds: PLAYED_KINDS };
      return launched(servers, request, (alongside) => launchItem(db(), request, alongside));
    },
  });
}
