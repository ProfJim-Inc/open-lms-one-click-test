import {
  AiCheckResult,
  AiProviderBody,
  AiProviderParams,
  type AiProviderId,
} from '@open-lms/contracts';
import { findAiKey, type Database } from '@open-lms/db';
import { type Log } from '../http/request-context.js';
import { type Api } from '../http/route.js';
import { AiProviderError, callProvider } from '../modules/ai-provider/call.js';
import { boxOf, endpointFor, keyNeeded } from '../modules/ai-provider/input.js';
import { ownerOf, type AiProviders } from '../modules/ai-provider/settings.js';
import { type SecretBox } from '../modules/secrets/secret-box.js';

// The web app stops waiting for an answer after 8 seconds.
const CHECK_MS = 6000;
// The least OpenAI takes. A check needs the provider to say yes, not a full answer.
const CHECK_TOKENS = 16;

/** The key to check: the one given, or the saved one, which only goes to its saved address. */
async function keyToCheck(
  db: Database,
  box: SecretBox,
  organisationId: string,
  asked: { provider: AiProviderId; endpoint: string | null; key?: string },
): Promise<string> {
  const { provider, endpoint, key } = asked;
  if (key) {
    return key;
  }
  const saved = await findAiKey(db, organisationId, provider);
  const opened = saved?.endpoint === endpoint ? box.open(saved, ownerOf(saved)) : undefined;
  if (opened === undefined) {
    throw keyNeeded();
  }
  return opened;
}

async function resultOf(provider: AiProviderId, call: Promise<unknown>, log: Log) {
  try {
    await call;
    return { result: 'ok' } as const;
  } catch (err) {
    if (!(err instanceof AiProviderError)) {
      throw err;
    }
    const { reason, status } = err;
    log({ level: 'info', msg: 'ai provider check failed', provider, reason, status });
    return AiCheckResult.parse({ result: reason });
  }
}

/** Asks the provider for a word or two, so a wrong key or model is found while the admin is here. */
export function registerAiProviderCheck(api: Api, db: () => Database, ai: AiProviders): void {
  api.route({
    method: 'post',
    path: '/admin/ai-provider/:provider/check',
    access: 'platform.manage',
    params: AiProviderParams,
    body: AiProviderBody,
    response: AiCheckResult,
    errors: ['conflict'],
    handler: async ({ principal, params: { provider }, body, log }) => {
      const box = boxOf(ai);
      const endpoint = endpointFor(provider, body);
      const asked = { provider, endpoint, key: body.key };
      const key = await keyToCheck(db(), box, principal.organisationId, asked);
      const request = { model: body.model, key, endpoint, prompt: 'Say yes.' };
      const call = callProvider(
        provider,
        { ...request, maxTokens: CHECK_TOKENS },
        { timeoutMs: CHECK_MS, fetch: ai.fetch },
      );
      return resultOf(provider, call, log);
    },
  });
}
