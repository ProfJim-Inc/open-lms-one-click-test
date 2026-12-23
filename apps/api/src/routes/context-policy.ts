import {
  ContextPolicyBody,
  ContextPolicyParams,
  ContextPolicyResponse,
  type Permission,
} from '@open-lms/contracts';
import { saveContextPolicy, type Database } from '@open-lms/db';
import { type Api } from '../http/route.js';
import { findPolicy, type PolicyRow } from '../modules/context/policy.queries.js';
import { actorOf } from '../people/answer.js';

// What learner data leaves the LMS is a privacy decision, so it has its own permission.
const ACCESS: Permission = 'context.manage';
const PATH = '/admin/items/:itemId/context-policy';

// No stored policy is the default deny: the item gets nothing.
function answerOf(itemId: string, row: PolicyRow | undefined): ContextPolicyResponse {
  if (!row) {
    return { itemId, allowedFields: [] };
  }
  return { itemId, allowedFields: row.allowedFields, updatedAt: row.updatedAt.toISOString() };
}

export function registerContextPolicyRoutes(api: Api, db: () => Database): void {
  /** Which learner fields an item may receive, in the caller's organisation. */
  api.route({
    method: 'get',
    path: PATH,
    access: ACCESS,
    params: ContextPolicyParams,
    response: ContextPolicyResponse,
    handler: async ({ principal, params }) => {
      const key = { organisationId: principal.organisationId, itemId: params.itemId };
      return answerOf(params.itemId, await findPolicy(db(), key));
    },
  });

  /** Sets that list for the caller's organisation only, and records the change in the audit log. */
  api.route({
    method: 'put',
    path: PATH,
    access: ACCESS,
    params: ContextPolicyParams,
    body: ContextPolicyBody,
    response: ContextPolicyResponse,
    handler: async ({ principal, requestId, params, body, log }) => {
      const saved = await saveContextPolicy(db(), actorOf(principal, requestId), {
        itemId: params.itemId,
        allowedFields: body.allowedFields,
      });
      // A count, not the fields: which data an item gets is read from the policy, not the logs.
      const fieldCount = saved.allowedFields.length;
      log({ level: 'info', msg: 'context policy saved', itemId: params.itemId, fieldCount });
      return answerOf(params.itemId, saved);
    },
  });
}
