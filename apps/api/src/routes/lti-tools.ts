import { z } from 'zod';
import {
  LtiPlatformKey,
  LtiPlatformKeyList,
  LtiTool,
  LtiToolChange,
  LtiToolChoices,
  LtiToolInput,
  LtiToolList,
  LtiToolParams,
} from '@open-lms/contracts';
import {
  changeLtiTool,
  createLtiTool,
  findLtiTool,
  listLtiTools,
  publishedPlatformKeys,
  removeLtiTool,
  rotatePlatformKey,
  type Database,
  type LtiToolValues,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { type LtiContext } from '../lti/context.js';
import { actorOf } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';
import { registerLtiToolCheck } from './lti-tool-check.js';
import { toLtiTool, toPlatformKey, toToolValues } from './lti-tool-shapes.js';

const PATH = '/admin/lti/tools';
const ONE = `${PATH}/:toolId`;
const ACCESS = 'platform.manage';
const policy = peoplePolicy(ACCESS);
const forbidden = () => new ApiError('forbidden', 'You are not allowed to do this');
const noSuchTool = () => new ApiError('not_found', 'There is no such LTI tool');

function registerCreateAndList(api: Api, db: () => Database, lti: () => LtiContext): void {
  api.route({
    method: 'post',
    path: PATH,
    access: ACCESS,
    body: LtiToolInput,
    response: LtiTool,
    status: 201,
    errors: ['lti_unavailable'],
    handler: async ({ principal, requestId, body }) => {
      const { settings } = lti();
      const values = (await toToolValues(body, settings)) as LtiToolValues;
      const tool = await createLtiTool(db(), actorOf(principal, requestId), policy, values);
      if (!tool) {
        throw forbidden();
      }
      return toLtiTool(tool, settings);
    },
  });
  api.route({
    method: 'get',
    path: PATH,
    access: ACCESS,
    response: LtiToolList,
    errors: ['lti_unavailable'],
    handler: async ({ principal }) => {
      const { settings, installMode } = lti();
      const tools = await listLtiTools(db(), principal.organisationId);
      return {
        items: tools.map((tool) => toLtiTool(tool, settings)),
        sharesPersonData: installMode === 'connected',
      };
    },
  });
}

/** For a course author choosing the tool a course launches. */
function registerChoices(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: '/lti-tools',
    access: 'courses.manage',
    response: LtiToolChoices,
    handler: async ({ principal }) => ({
      items: (await listLtiTools(db(), principal.organisationId)).map(({ id, name }) => ({
        id,
        name,
      })),
    }),
  });
}

const REMOVAL_REFUSED = {
  in_use: () => new ApiError('conflict', 'A course launches this tool; change the course first'),
  not_allowed: forbidden,
  not_found: noSuchTool,
};

function registerReadAndChange(api: Api, db: () => Database, lti: () => LtiContext): void {
  api.route({
    method: 'get',
    path: ONE,
    access: ACCESS,
    params: LtiToolParams,
    response: LtiTool,
    errors: ['not_found', 'lti_unavailable'],
    handler: async ({ principal, params }) => {
      const { settings } = lti();
      const tool = await findLtiTool(db(), principal.organisationId, params.toolId);
      if (!tool) {
        throw noSuchTool();
      }
      return toLtiTool(tool, settings);
    },
  });
  api.route({
    method: 'patch',
    path: ONE,
    access: ACCESS,
    params: LtiToolParams,
    body: LtiToolChange,
    response: LtiTool,
    errors: ['not_found', 'lti_unavailable'],
    handler: async ({ principal, requestId, params, body }) => {
      const { settings } = lti();
      const changes = await toToolValues(body, settings);
      const actor = actorOf(principal, requestId);
      const result = await changeLtiTool(db(), actor, policy, params.toolId, changes);
      if (result.status !== 'changed') {
        throw result.status === 'not_found' ? noSuchTool() : forbidden();
      }
      return toLtiTool(result.tool, settings);
    },
  });
}

function registerRemove(api: Api, db: () => Database, lti: () => LtiContext): void {
  api.route({
    method: 'delete',
    path: ONE,
    access: ACCESS,
    params: LtiToolParams,
    response: z.null(),
    status: 204,
    errors: ['not_found', 'conflict', 'lti_unavailable'],
    handler: async ({ principal, requestId, params }) => {
      lti();
      const result = await removeLtiTool(
        db(),
        actorOf(principal, requestId),
        policy,
        params.toolId,
      );
      if (result !== 'removed') {
        throw REMOVAL_REFUSED[result]();
      }
      return null;
    },
  });
}

function registerKeys(api: Api, db: () => Database, lti: () => LtiContext): void {
  api.route({
    method: 'get',
    path: '/admin/lti/keys',
    access: ACCESS,
    response: LtiPlatformKeyList,
    errors: ['lti_unavailable'],
    handler: async () => {
      lti();
      return { items: (await publishedPlatformKeys(db())).map(toPlatformKey) };
    },
  });
  /** A new key, published now and signing in ten minutes; the current one stays published. */
  api.route({
    method: 'post',
    path: '/admin/lti/keys/rotate',
    access: ACCESS,
    response: LtiPlatformKey,
    status: 201,
    errors: ['lti_unavailable'],
    handler: async ({ principal, requestId }) => {
      const ctx = lti();
      await ctx.keys.signingKey();
      const actor = actorOf(principal, requestId);
      const key = await rotatePlatformKey(db(), actor, policy, await ctx.keys.newKey());
      if (!key) {
        throw forbidden();
      }
      return toPlatformKey(key);
    },
  });
}

export function registerLtiToolRoutes(api: Api, db: () => Database, lti: () => LtiContext): void {
  registerCreateAndList(api, db, lti);
  registerChoices(api, db);
  registerReadAndChange(api, db, lti);
  registerRemove(api, db, lti);
  registerLtiToolCheck(api, db, lti);
  registerKeys(api, db, lti);
}
