import { MyNameBody } from '@open-lms/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { saveMyName } from '../../_client/learner-api';
import { NAME_COPY, whyInvalid, whyNotSaved } from './own-name-copy';

export interface OwnName {
  /** The name to show: the one just saved, until the server's own copy arrives. */
  name: string;
  /** What a screen reader hears after a save. */
  said: string;
  editing: boolean;
  saving: boolean;
  text: string;
  problem: string | null;
  /** Counts the refusals of one text: the same words again are a new problem to tell. */
  refusals: number;
  edit: () => void;
  type: (text: string) => void;
  /** Does nothing during a save: its answer still has to reach the person. */
  cancel: () => void;
  save: () => Promise<void>;
}

type Draft = Pick<OwnName, 'text' | 'problem' | 'refusals' | 'saving'>;
const NO_DRAFT: Draft = { text: '', problem: null, refusals: 0, saving: false };

/** The name to show, and what to do with one the API has just taken. */
function useShownName(given: string): { name: string; said: string; took: (name: string) => void } {
  const router = useRouter();
  const [saved, setSaved] = useState<{ over: string; name: string } | null>(null);
  const took = (name: string): void => {
    setSaved({ over: given, name });
    // The name is on other pages too, and the browser keeps pages it has shown.
    router.refresh();
  };
  return {
    name: saved?.over === given ? saved.name : given,
    said: saved === null ? '' : NAME_COPY.saved(saved.name),
    took,
  };
}

/** The person's name and the change they are making to it. `email` is no name to start from. */
export function useOwnName(given: string, email: string | undefined): OwnName {
  const { name, said, took } = useShownName(given);
  const [draft, setDraft] = useState<Draft | null>(null);
  const start = name === email ? '' : name;
  const { text, problem, refusals, saving } = draft ?? NO_DRAFT;
  const type = (typed: string): void => setDraft({ ...NO_DRAFT, text: typed });
  const refuse = (why: string): void =>
    setDraft({ text, problem: why, refusals: refusals + 1, saving: false });

  async function send(displayName: string): Promise<void> {
    setDraft({ text, problem: null, refusals, saving: true });
    const result = await saveMyName(displayName);
    if (result.ok) {
      took(result.data.displayName ?? displayName);
      setDraft(null);
    } else {
      refuse(whyNotSaved(result.failure));
    }
  }

  async function save(): Promise<void> {
    const body = MyNameBody.safeParse({ displayName: text });
    if (!body.success) {
      refuse(whyInvalid(text));
    } else if (body.data.displayName === start) {
      setDraft(null);
    } else if (!saving) {
      await send(body.data.displayName);
    }
  }

  const edit = (): void => setDraft({ ...NO_DRAFT, text: start });
  const cancel = (): void => setDraft((now) => (now?.saving ? now : null));
  const editing = draft !== null;
  // An old success is not said again once something went wrong after it.
  const heard = problem === null ? said : '';
  return { name, said: heard, editing, saving, text, problem, refusals, edit, type, cancel, save };
}
