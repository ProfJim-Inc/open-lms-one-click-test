import { LtiToolCheck, LtiToolParams } from '@open-lms/contracts';
import { findLtiTool, type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { type LtiContext } from '../lti/context.js';
import { checkTool } from '../lti/tool-check.js';

/**
 * Only for a saved tool: what is called was typed in by an admin and is in the audit log, so this
 * is no way to try addresses out unseen.
 */
export function registerLtiToolCheck(api: Api, db: () => Database, lti: () => LtiContext): void {
  api.route({
    method: 'post',
    path: '/admin/lti/tools/:toolId/test',
    access: 'platform.manage',
    params: LtiToolParams,
    response: LtiToolCheck,
    errors: ['not_found', 'too_many_requests', 'lti_unavailable'],
    handler: async ({ principal, params }) => {
      const { checkLimit, toolFetch } = lti();
      const tool = await findLtiTool(db(), principal.organisationId, params.toolId);
      if (!tool) {
        throw new ApiError('not_found', 'There is no such LTI tool');
      }
      if (!checkLimit(principal.organisationId)) {
        throw new ApiError('too_many_requests', 'Too many tests. Try again in a minute.');
      }
      return checkTool(tool, toolFetch);
    },
  });
}
