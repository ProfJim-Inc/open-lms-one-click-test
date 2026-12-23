import { CompleteSetup, Setup } from '@open-lms/contracts';
import { completeSetup, getSetup, type Database, type SetupRecord } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { actorOf, refusalOf } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';

const PATH = '/admin/setup';
const ACCESS = 'platform.manage';
const policy = peoplePolicy(ACCESS);

function answer(row: SetupRecord): Setup {
  return { ...row, completedAt: row.completedAt?.toISOString() ?? null };
}

export function registerSetupRoutes(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: PATH,
    access: ACCESS,
    response: Setup,
    handler: async ({ principal }) => answer(await getSetup(db(), principal.organisationId)),
  });

  api.route({
    method: 'put',
    path: PATH,
    access: ACCESS,
    body: CompleteSetup,
    response: Setup,
    errors: ['conflict'],
    handler: async ({ principal, requestId, body }) => {
      const result = await completeSetup(db(), actorOf(principal, requestId), policy, body);
      if (result === 'not_allowed') {
        throw refusalOf(result);
      }
      if (result === 'conflict') {
        throw new ApiError('conflict', 'Setup has changed. Reload it and try again.');
      }
      return answer(result);
    },
  });
}
