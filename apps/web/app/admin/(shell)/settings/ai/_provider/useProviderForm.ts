'use client';

import type { AiProviderId, AiProviderSettings, AiProviderState } from '@open-lms/contracts';
import { useRef, useState } from 'react';
import { aiProviderAction } from './actions';
import type { AiField, AiProviderAction, AiProviderAnswer } from './change';

type Values = Record<AiField, string>;
export type Doing = AiProviderAction['do'];

const valuesOf = ({ model, endpoint }: AiProviderState): Values => ({
  model,
  endpoint: endpoint ?? '',
  key: '',
});

const stateIn = ({ providers }: AiProviderSettings, id: AiProviderId): AiProviderState =>
  providers.find(({ provider }) => provider === id) ?? {
    provider: id,
    model: '',
    endpoint: null,
    key: null,
  };

/** Sends one action at a time and keeps how it ended. */
function useSend() {
  const busy = useRef(false);
  const [doing, setDoing] = useState<Doing | null>(null);
  const [answer, setAnswer] = useState<AiProviderAnswer | null>(null);
  const send = async (action: AiProviderAction): Promise<AiProviderAnswer | null> => {
    if (busy.current) {
      return null;
    }
    busy.current = true;
    setDoing(action.do);
    setAnswer(null);
    const said = await aiProviderAction(action).catch(() => ({ kind: 'failed' }) as const);
    busy.current = false;
    setDoing(null);
    setAnswer(said);
    return said;
  };
  return { doing, answer, clear: () => setAnswer(null), send };
}

/** What an action sends. A key goes only when one was typed; an address only for Azure. */
function actionOf(what: Doing, provider: AiProviderId, values: Values): AiProviderAction {
  if (what === 'use' || what === 'remove') {
    return { do: what, provider };
  }
  const { key, model, endpoint } = values;
  const address = provider === 'azure_openai' ? { endpoint } : {};
  return { do: what, provider, body: { model, ...(key && { key }), ...address } };
}

/** The section's state: the providers as stored, the one shown, and what was typed for it. */
export function useProviderForm(initial: AiProviderSettings) {
  const [settings, setSettings] = useState(initial);
  const [id, setId] = useState<AiProviderId>(initial.inUse ?? 'openai');
  const shown = stateIn(settings, id);
  const [values, setValues] = useState(() => valuesOf(shown));
  const [replacing, setReplacing] = useState(false);
  const { send, clear, ...sending } = useSend();

  const show = (from: AiProviderSettings, provider: AiProviderId): void => {
    setId(provider);
    setValues(valuesOf(stateIn(from, provider)));
    setReplacing(false);
  };
  const run = async (what: Doing): Promise<void> => {
    const answer = await send(actionOf(what, id, values));
    if (answer?.kind === 'saved') {
      setSettings(answer.settings);
      // Drops the key from the page as soon as it is stored.
      show(answer.settings, id);
    } else if (answer?.kind === 'invalid' && answer.fields.includes('key')) {
      // A new address needs the key again: its field is closed while a key is saved.
      setReplacing(true);
    }
  };
  return {
    settings,
    shown,
    values,
    ...sending,
    pick: (provider: AiProviderId) => {
      clear();
      show(settings, provider);
    },
    type: (field: AiField, value: string) => {
      clear();
      setValues((now) => ({ ...now, [field]: value }));
    },
    keyOpen: shown.key === null || replacing,
    replace: setReplacing,
    run,
  };
}
export type ProviderForm = ReturnType<typeof useProviderForm>;
