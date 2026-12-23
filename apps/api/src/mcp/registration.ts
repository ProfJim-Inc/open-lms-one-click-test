import type { Express } from 'express';
import { z } from 'zod';
import { readBody } from '../http/body.js';
import type { Log } from '../http/request-context.js';
import type { AssistantAccess } from './access.js';
import { logClientRequest } from './events.js';
import { isKeycloak, mountSignInMetadata, REGISTRATION_PATH } from './sign-in-metadata.js';

// The callbacks scripts/register-mcp-client.mjs allows. Keycloak still checks the exact one.
const CLIENTS = [
  { id: 'lms-claude', callback: /^https:\/\/claude\.ai\/api\/mcp\/auth_callback$/ },
  {
    id: 'lms-chatgpt',
    callback: /^https:\/\/chatgpt\.com\/connector(?:_platform_oauth_redirect|\/oauth\/[\w-]+)$/,
  },
];
// Nobody is signed in here, so a slow request must not hold its connection for long.
const BODY_WITHIN = 10_000;
const Registration = z.object({ redirect_uris: z.array(z.string()).min(1) });

const clientFor = (callbacks: string[]): string | undefined =>
  CLIENTS.find(({ callback }) => callbacks.every((uri) => callback.test(uri)))?.id;

/**
 * Tells an assistant the client ID an administrator already registered for it, so nobody types
 * it. Nothing is created and the ID is public: signing in still needs Keycloak and the learner.
 */
export function mountRegistration(
  app: Pick<Express, 'get' | 'post'>,
  access: AssistantAccess,
  log: Log,
): void {
  if (!isKeycloak(access.issuer)) {
    return;
  }
  mountSignInMetadata(app, access);
  app.post(REGISTRATION_PATH, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const body = await readBody(req, res, undefined, BODY_WITHIN);
    const callbacks = Registration.safeParse(body).data?.redirect_uris;
    const client = callbacks && clientFor(callbacks);
    logClientRequest(log, res, client);
    if (!client) {
      res.status(400).json({
        error: 'invalid_redirect_uri',
        error_description: 'Only the callbacks of Claude and ChatGPT are accepted',
      });
      return;
    }
    res.status(201).json({
      client_id: client,
      redirect_uris: callbacks,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    });
  });
}
