import { type AiProviderId } from '@open-lms/contracts';
import { findAiKey, type Database } from '@open-lms/db';
import { AiProviderError, callProvider } from './call.js';
import { TEXT_PROVIDERS } from './providers.js';
import { ownerOf, type AiProviders } from './settings.js';

const TIMEOUT_MS = 120_000;
const MAX_TOKENS = 16_000;

export interface GenerateTextInput {
  system?: string;
  prompt: string;
}

export interface GeneratedText {
  text: string;
  provider: AiProviderId;
  model: string;
}

/**
 * Text from the provider this organisation has in use. Every AI feature calls this, so none
 * handles a key. Throws `AiProviderError`, whose `reason` says why there is no text.
 */
export async function generateText(
  { db, ai }: { db: Database; ai: AiProviders },
  organisationId: string,
  { system, prompt }: GenerateTextInput,
): Promise<GeneratedText> {
  const { status, box, fetch } = ai;
  const saved = status === 'ready' ? await findAiKey(db, organisationId) : undefined;
  if (!saved || !box) {
    throw new AiProviderError('not_set_up');
  }
  const { provider, model, endpoint } = saved;
  const key = box.open(saved, ownerOf(saved));
  if (key === undefined) {
    throw new AiProviderError('key_unreadable');
  }
  const request = { model, key, endpoint, system, prompt, maxTokens: MAX_TOKENS };
  const answer = await callProvider(provider, request, { timeoutMs: TIMEOUT_MS, fetch });
  const text = TEXT_PROVIDERS[provider].read(answer);
  if (text === undefined) {
    throw new AiProviderError('no_answer');
  }
  return { text, provider, model };
}
