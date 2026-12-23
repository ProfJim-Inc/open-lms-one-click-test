import { z } from 'zod';

/** The AI services an admin can choose from, in the order the page lists them. */
export const AI_PROVIDERS = ['openai', 'anthropic', 'google', 'azure_openai'] as const;
export const AiProviderId = z.enum(AI_PROVIDERS);
export type AiProviderId = z.infer<typeof AiProviderId>;

export const AI_PROVIDER_NAMES: Readonly<Record<AiProviderId, string>> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google Gemini',
  azure_openai: 'Azure OpenAI',
};

const AZURE_HOST = /^[a-z0-9][a-z0-9-]{0,62}\.(?:openai|cognitiveservices)\.azure\.com$/;

/**
 * The https origin of an Azure OpenAI resource, or undefined for any other address. The key is
 * sent there, so nothing but a resource at Azure is accepted. A pasted path is dropped.
 */
export function azureEndpointOf(text: string): string | undefined {
  const url = URL.canParse(text.trim()) ? new URL(text.trim()) : undefined;
  const plain = url?.protocol === 'https:' && !url.port && !url.username && !url.password;
  return url && plain && AZURE_HOST.test(url.hostname) ? url.origin : undefined;
}

// As an admin pastes it: one word, so it cannot break out of a request header. Longer than the four
// characters that are shown again.
const ProviderKey = z
  .string()
  .trim()
  .min(12, { message: 'This is too short to be a key' })
  .max(1000)
  .regex(/^[\x21-\x7e]+$/, { message: 'Paste the key on its own, with no spaces in it' });

export const AiProviderParams = z.object({ provider: AiProviderId });

/** What to save or check. Without `key`, the saved one is kept. */
export const AiProviderBody = z.strictObject({
  model: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/, {
      message: 'Give the model as the provider writes it, with no spaces',
    }),
  /** Azure OpenAI only: the address of the resource. */
  endpoint: z
    .string()
    .max(300)
    .refine((text) => azureEndpointOf(text) !== undefined, {
      message: 'Give an https address ending in openai.azure.com or cognitiveservices.azure.com',
    })
    .optional(),
  key: ProviderKey.optional(),
});
export type AiProviderBody = z.infer<typeof AiProviderBody>;

/** Whether this install can keep and use a key, and if not, what IT has to change. */
export const AI_PROVIDER_STATUSES = [
  'ready',
  /** No key to encrypt with is set. */
  'no_install_key',
  /** One is set, but it cannot be used. */
  'bad_install_key',
  /** The install is not allowed to call services outside it. */
  'internal_only',
] as const;

/** What is known of a saved key. Never the key. */
export const SavedAiKey = z.object({
  lastFour: z.string().max(4),
  changedAt: z.iso.datetime(),
  /** Null when that person is no longer listed. */
  changedBy: z.string().nullable(),
  /** The install lost the key that opens it, so it has to be replaced. */
  unreadable: z.boolean(),
});
export type SavedAiKey = z.infer<typeof SavedAiKey>;

export const AiProviderState = z.object({
  provider: AiProviderId,
  /** The saved model, or the one suggested; empty when only the admin can know it. */
  model: z.string(),
  endpoint: z.string().nullable(),
  key: SavedAiKey.nullable(),
});
export type AiProviderState = z.infer<typeof AiProviderState>;

export const AiProviderSettings = z.object({
  status: z.enum(AI_PROVIDER_STATUSES),
  inUse: AiProviderId.nullable(),
  providers: z.array(AiProviderState),
});
export type AiProviderSettings = z.infer<typeof AiProviderSettings>;

export const AI_CHECK_RESULTS = [
  'ok',
  'key_refused',
  /** The key works, but not for this model, or there is no such model. */
  'no_model_access',
  /** Too many requests, or no credit left. */
  'limit_reached',
  /** The provider did not take the request: often a model that does not write text. */
  'not_accepted',
  'unreachable',
] as const;
export const AiCheckResult = z.object({ result: z.enum(AI_CHECK_RESULTS) });
export type AiCheckResult = z.infer<typeof AiCheckResult>;
