import type { IncomingMessage, ServerResponse } from 'node:http';
import type { McpSettings, UpdateMcpSettings } from '@open-lms/contracts';
import { failure } from './answers.ts';
import { permissionsNow, send, readJson, whoCalls, personaFailure } from './people.ts';
import { PEOPLE } from './personas.ts';

const settings = new Map<string, McpSettings>();

// People in the same organisation share changes within one test run.
function organisationKey(token: string) {
  const [name, run] = token.split('~');
  return PEOPLE[name as keyof typeof PEOPLE].organisationId + '~' + (run ?? '');
}

export async function answerMcp(req: IncomingMessage, res: ServerResponse, url: URL) {
  const caller = whoCalls(req);
  if ('status' in caller) {
    return send(res, personaFailure(caller));
  }
  const key = organisationKey(caller.token);
  const current = settings.get(key) ?? {
    enabled: true,
    chatgpt: true,
    claude: false,
    version: 0,
    serverEnabled: true,
    url: 'https://learn.example.org/mcp',
  };
  if (url.pathname === '/me/mcp-connection') {
    if (req.method !== 'GET') {
      return send(res, failure('not_found'));
    }
    const providers = (['claude', 'chatgpt'] as const).filter(
      (name) => current.serverEnabled && current.enabled && current[name],
    );
    const enabled = providers.length > 0;
    return send(res, {
      status: 200,
      body: { enabled, url: enabled ? current.url : null, providers },
    });
  }
  if (!permissionsNow(caller.token).includes('platform.manage')) {
    return send(res, failure('forbidden'));
  }
  if (req.method === 'PATCH') {
    const update = (await readJson(req)) as UpdateMcpSettings;
    if (update.version !== current.version) {
      return send(res, failure('conflict'));
    }
    settings.set(key, { ...current, ...update, version: current.version + 1 });
  }
  send(res, { status: 200, body: settings.get(key) ?? current });
}
