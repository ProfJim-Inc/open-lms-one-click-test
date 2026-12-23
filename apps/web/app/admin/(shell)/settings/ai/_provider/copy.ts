import {
  AI_PROVIDER_NAMES,
  type AiCheckResult,
  type AiProviderId,
  type AiProviderSettings,
  type AiProviderState,
  type SavedAiKey,
} from '@open-lms/contracts';
import type { AiField, AiProviderFailure } from './change';

export const TITLE = 'AI provider';
export const DESCRIPTION =
  'AI features use your own account at one of these providers. Add a key for each one you want.';
export const CARD_TITLE = 'Provider and key';
export const PICK = 'Provider';
export const UNREADABLE_LIST = 'The AI provider settings could not be read. Reload to try again.';

type NotReady = Exclude<AiProviderSettings['status'], 'ready'>;

/** What IT has to change on the server before a key can be saved. */
export const NOT_READY: Readonly<Record<NotReady, string>> = {
  no_install_key:
    'IT has to set CONNECTOR_SECRETS_KEY on the API server first. It encrypts the keys you save here. Until then nothing can be saved.',
  bad_install_key:
    'CONNECTOR_SECRETS_KEY on the API server cannot be used. IT can find the reason in the API log. Until then nothing can be saved.',
  internal_only:
    'This install is internal only, so no AI provider is called. To change that, IT has to set CONTEXT_INSTALL_MODE to connected on the API server. Until then nothing can be saved.',
};

export const nameOf = (provider: AiProviderId): string => AI_PROVIDER_NAMES[provider];

export const savedText = ({ lastFour }: SavedAiKey): string => `Saved, ends in ${lastFour}`;

/** The line under a provider's name in the list. */
export function stateText({ provider, key }: AiProviderState, inUse: AiProviderId | null): string {
  if (!key) {
    return 'No key';
  }
  return provider === inUse ? `In use. ${savedText(key)}` : savedText(key);
}

const DATE = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
export const changedText = ({ changedAt, changedBy }: SavedAiKey): string =>
  `Changed ${DATE.format(new Date(changedAt))} by ${changedBy ?? 'someone no longer listed'}`;

export const LOST_KEY = 'This key can no longer be read. Replace it to use this provider.';

export const FIELD_ERRORS: Readonly<Record<AiField, string>> = {
  key: 'Paste the whole key, with no spaces. A new endpoint needs its key again.',
  model: 'Give the model as the provider writes it, with no spaces.',
  endpoint: 'Give an https address that ends in openai.azure.com or cognitiveservices.azure.com.',
};

export const CHECKED: Readonly<Record<AiCheckResult['result'], string>> = {
  ok: 'The key works with this model.',
  key_refused: 'The provider refused this key. Check that it is whole and still active.',
  no_model_access: 'This key cannot use this model, or there is no such model.',
  limit_reached: 'The account has reached a limit or has no credit left. Check it at the provider.',
  not_accepted: 'The provider did not accept this model for writing text. Try another one.',
  unreachable: 'The provider did not answer. Check that the server can reach it, then try again.',
};

const FAILED = 'That did not work. Reload to see what is saved now.';
export const FAILURES: Readonly<Record<AiProviderFailure['kind'], string>> = {
  invalid: 'Check the fields marked above.',
  refused: 'You were signed out, or may no longer change this.',
  stale: 'Something changed since you opened this page. Reload to see it.',
  failed: FAILED,
};

export const removeCopy = (provider: AiProviderId, isInUse: boolean) => ({
  title: `Remove the ${nameOf(provider)} key?`,
  message: isInUse
    ? 'AI features stop until you choose another provider. The key still works at the provider, so delete it there too.'
    : 'The key still works at the provider, so delete it there too.',
});
