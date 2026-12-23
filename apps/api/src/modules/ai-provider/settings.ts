import { type AiProviderSettings } from '@open-lms/contracts';
import { allAiKeys, resealAiKey, type Database } from '@open-lms/db';
import { type Log } from '../../http/request-context.js';
import { reasonOf } from '../../errors.js';
import { contextInstallMode } from '../context/install-mode.js';
import { loadSecretBox, type Env } from '../secrets/install-key.js';
import { type SecretBox, type SecretOwner } from '../secrets/secret-box.js';

/** What keeps and opens the AI provider keys of this install. */
export interface AiProviders {
  /** Anything but `ready` means that no key is saved and no provider is called. */
  status: AiProviderSettings['status'];
  box?: SecretBox;
  /** Stands in for the network in tests. */
  fetch?: typeof fetch;
}

export const NO_AI_PROVIDERS: AiProviders = { status: 'no_install_key' };

interface AiKeyPlace {
  organisationId: string;
  provider: string;
  endpoint: string | null;
}

/**
 * What an AI key is sealed to: whose it is, and the address it goes to when an admin gave one.
 * A connector's sealed key does not open as one, nor the reverse.
 */
export const ownerOf = ({ organisationId, provider, endpoint }: AiKeyPlace): SecretOwner => ({
  organisationId,
  provider,
  secretFor: 'ai-provider',
  ...(endpoint !== null && { sentTo: endpoint }),
});

/** Needs no switch of its own: with a key to encrypt with, an admin can add a provider. */
export async function loadAiProviders(env: Env, log: Log): Promise<AiProviders> {
  try {
    const box = await loadSecretBox(env);
    if (!box) {
      return NO_AI_PROVIDERS;
    }
    return { box, status: contextInstallMode(env) === 'connected' ? 'ready' : 'internal_only' };
  } catch (err) {
    log({ level: 'error', msg: `${(err as Error).message}. AI providers are off until then.` });
    return { status: 'bad_install_key' };
  }
}

/** Seals every AI key again after the install key changed, so the previous one can go. */
export async function resealAiKeys(db: Database, { box }: AiProviders, log: Log): Promise<void> {
  if (!box) {
    return;
  }
  try {
    const old = (await allAiKeys(db)).filter((row) => box.isOld(row));
    let sealed = 0;
    for (const row of old) {
      const owner = ownerOf(row);
      const key = box.open(row, owner);
      if (key !== undefined) {
        await resealAiKey(db, row, box.seal(key, owner));
        sealed += 1;
      }
    }
    if (old.length > 0) {
      const lost = old.length - sealed;
      log({ level: 'info', msg: 'ai provider keys sealed again', sealed, lost });
    }
  } catch (err) {
    log({ level: 'error', msg: 'ai provider keys not sealed again', error: reasonOf(err) });
  }
}
