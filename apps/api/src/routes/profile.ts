import { LearnerProfile } from '@open-lms/contracts';
import { type Database } from '@open-lms/db';
import { z } from 'zod';
import { type Principal } from '../auth/principal.js';
import { ApiError } from '../errors.js';
import { type Log } from '../http/request-context.js';
import { type Api } from '../http/route.js';
import { getLearnerProfile } from '../modules/profile/profile.service.js';

const LearnerParams = z.object({ userId: z.uuid() });

// One answer for another organisation's learner, a deactivated one and an unknown id, so ids
// cannot be probed across organisations.
const NO_SUCH_LEARNER = 'There is no such learner';

async function readProfile(db: Database, principal: Principal, learnerId: string, log: Log) {
  const profile = await getLearnerProfile(db, principal.organisationId, learnerId);
  if (!profile) {
    log({ level: 'info', msg: 'learner profile refused', learnerId, reason: 'not_found' });
    throw new ApiError('not_found', NO_SUCH_LEARNER);
  }
  const self = learnerId === principal.id;
  log({ level: 'info', msg: 'learner profile read', learnerId, self });
  return profile;
}

export function registerProfileRoutes(api: Api, db: () => Database): void {
  /** The signed-in learner's own profile. */
  api.route({
    method: 'get',
    path: '/me/profile',
    access: 'signed-in',
    response: LearnerProfile,
    errors: ['not_found'],
    mcp: {
      name: 'get_my_learning_profile',
      description:
        "Get the signed-in learner's job role, teams, current level and " +
        'target level for each skill, and their weaknesses (skills furthest below target first). ' +
        'Use it to tailor coaching or practice to what they most need.',
    },
    handler: ({ principal, log }) => readProfile(db(), principal, principal.id, log),
  });

  /** Any learner's profile in the caller's own organisation, for admins and managers. */
  api.route({
    method: 'get',
    path: '/admin/learners/:userId/profile',
    access: 'progress.read',
    params: LearnerParams,
    response: LearnerProfile,
    errors: ['not_found'],
    handler: ({ principal, params, log }) => readProfile(db(), principal, params.userId, log),
  });
}
