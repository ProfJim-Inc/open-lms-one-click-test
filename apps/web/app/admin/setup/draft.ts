import { SetupChoices, type Setup } from '@open-lms/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';

// A name can be incomplete while the admin is typing it.
const Draft = z.strictObject({ name: z.string(), choices: SetupChoices });
export type Draft = z.infer<typeof Draft>;

function fromSetup(setup: Setup): Draft {
  return {
    name: setup.name,
    choices: setup.choices ?? { signIn: 'company', people: 'sync', content: 'bring' },
  };
}

function restore(key: string): Draft | undefined {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? Draft.safeParse(JSON.parse(raw)).data : undefined;
  } catch {
    return undefined;
  }
}

function store(key: string, draft: Draft | null): void {
  try {
    if (draft) {
      window.sessionStorage.setItem(key, JSON.stringify(draft));
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Storage can be blocked. Edits still live in memory while the wizard is open.
  }
}

/** A revalidated page can arrive before or after the action result. Use the newer version. */
export function useSetupDraft(organisationId: string, initial: Setup) {
  const [confirmed, setConfirmed] = useState<Setup | null>(null);
  const saved = confirmed && confirmed.version > initial.version ? confirmed : initial;
  const key = `lms_setup_draft:${organisationId}:${saved.version}`;
  const [edits, setEdits] = useState<{ key: string; value: Draft } | null>(null);
  const draft = edits?.key === key ? edits.value : fromSetup(saved);

  // Start with the server's answers for hydration. Even in memory, ignore an older draft.
  useEffect(() => {
    const value = restore(key);
    if (value) {
      setEdits({ key, value });
    }
  }, [key]);

  const change = (value: Draft) => {
    setEdits({ key, value });
    store(key, value);
  };
  const accept = (setup: Setup) => {
    store(key, null);
    setConfirmed(setup);
    setEdits(null);
  };
  return { saved, draft, change, accept };
}
