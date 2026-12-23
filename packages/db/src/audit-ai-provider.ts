import { oneOf } from './audit-roles.js';
import { AI_KEY_PROVIDERS } from './schema/ai-provider.js';

const FIELDS = ['key', 'model', 'endpoint'] as const;

interface OfProvider {
  provider: (typeof AI_KEY_PROVIDERS)[number];
}

/** The AI provider records: which provider, and what kind of thing changed. Never a value. */
export interface AiProviderDetails {
  'ai_provider.saved': OfProvider & { changed: (typeof FIELDS)[number][] };
  'ai_provider.removed': OfProvider;
  'ai_provider.chosen': OfProvider;
}

const provider = (given: OfProvider): OfProvider => ({
  provider: oneOf(AI_KEY_PROVIDERS, given.provider, 'an AI provider'),
});

export const AI_PROVIDER_DETAILS = {
  'ai_provider.saved': (given: AiProviderDetails['ai_provider.saved']) => ({
    ...provider(given),
    changed: given.changed.map((field) => oneOf(FIELDS, field, 'a changed field')),
  }),
  'ai_provider.removed': provider,
  'ai_provider.chosen': provider,
};

const TARGET = 'ai_provider';
export const AI_PROVIDER_TARGETS: Record<keyof AiProviderDetails, string> = {
  'ai_provider.saved': TARGET,
  'ai_provider.removed': TARGET,
  'ai_provider.chosen': TARGET,
};
