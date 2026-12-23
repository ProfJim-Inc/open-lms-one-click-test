import { McpSettings, UpdateMcpSettings } from '@open-lms/contracts';
import { getMcpSettings, updateMcpSettings, type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import type { Api } from '../http/route.js';
import { actorOf, refusalOf } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';

const access = 'platform.manage';
const policy = peoplePolicy(access);
const path = '/admin/mcp';

/** Report saved preferences separately from the installation's ability to serve MCP. */
export function registerMcpSettings(api: Api, db: () => Database, resource?: string): void {
  const describe = (settings: UpdateMcpSettings): McpSettings => ({
    ...settings,
    serverEnabled: !!resource,
    url: resource ?? null,
  });

  api.route({
    method: 'get',
    path,
    access,
    response: McpSettings,
    handler: async ({ principal }) =>
      describe(await getMcpSettings(db(), principal.organisationId)),
  });

  api.route({
    method: 'patch',
    path,
    access,
    body: UpdateMcpSettings,
    response: McpSettings,
    errors: ['forbidden', 'conflict'],
    handler: async ({ principal, requestId, body }) => {
      if (!resource) {
        throw new ApiError('forbidden', 'MCP is disabled on this server');
      }
      const result = await updateMcpSettings(db(), actorOf(principal, requestId), policy, body);
      if (result.status === 'not_allowed') {
        throw refusalOf('not_allowed');
      }
      if (result.status !== 'updated') {
        throw new ApiError('conflict', 'MCP settings changed. Reload and try again.');
      }
      return describe(result.settings);
    },
  });
}
