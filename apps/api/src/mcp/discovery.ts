import { getMcpSettings, type Database } from '@open-lms/db';
import type { Express } from 'express';
import { z } from 'zod';
import { ASSISTANT_SCOPE } from '../auth/assistant-grant.js';
import type { Api } from '../http/route.js';
import type { AssistantAccess } from './access.js';

const PATH = '/.well-known/oauth-protected-resource/mcp';
const Provider = z.enum(['claude', 'chatgpt']);
const Connection = z.object({
  enabled: z.boolean(),
  url: z.url().nullable(),
  providers: z.array(Provider),
});

export function registerConnection(api: Api, db: () => Database, access?: AssistantAccess): void {
  api.route({
    method: 'get',
    path: '/me/mcp-connection',
    access: 'signed-in',
    response: Connection,
    handler: async ({ principal }) => {
      if (!access) {
        return { enabled: false, url: null, providers: [] };
      }
      const settings = await getMcpSettings(db(), principal.organisationId);
      const providers = settings.enabled ? Provider.options.filter((key) => settings[key]) : [];
      const enabled = providers.length > 0;
      return { enabled, url: enabled ? access.resource : null, providers };
    },
  });
}

export function mountDiscovery(app: Express, { name, resource, issuer }: AssistantAccess): string {
  app.get(PATH, (_req, res) => {
    res.set('Cache-Control', 'no-store').json({
      resource,
      resource_name: name,
      authorization_servers: [issuer],
      scopes_supported: [ASSISTANT_SCOPE],
      bearer_methods_supported: ['header'],
    });
  });
  const metadata = new URL(PATH, resource).href;
  return `Bearer resource_metadata="${metadata}", scope="${ASSISTANT_SCOPE}"`;
}
