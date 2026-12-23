'use client';

import type { ContextField } from '@open-lms/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { changeFieldAction } from './actions';
import type { ChangeResult, Refusal } from './change';
import type { AiItem } from './load';

export interface FieldChange {
  isAllowed: (field: ContextField) => boolean;
  /** One change at a time: while it is on its way the other switches do nothing. */
  saving: boolean;
  /** How the last change ended. */
  result: ChangeResult | null;
  change: (field: ContextField, allow: boolean) => Promise<void>;
  reload: () => void;
}

// The call never came back, or the page is older than the server's code.
const NO_ANSWER: Refusal = { kind: 'unsure' };

/** Saves each switch as it is used. A switch goes back when its change was not saved. */
export function useFieldChange({ id, allowed }: AiItem): FieldChange {
  const router = useRouter();
  const busy = useRef(false);
  const [stored, setStored] = useState(allowed);
  const [asked, setAsked] = useState<{ field: ContextField; allow: boolean } | null>(null);
  const [result, setResult] = useState<ChangeResult | null>(null);
  const sent = allowed.join();
  useEffect(() => {
    // The page was drawn again, perhaps with a change someone else made.
    setStored(allowed);
  }, [sent]);
  const change = async (field: ContextField, allow: boolean): Promise<void> => {
    // A second click lands before the first render that shows the first is on its way.
    if (busy.current) {
      return;
    }
    busy.current = true;
    setAsked({ field, allow });
    setResult(null);
    const answer = await changeFieldAction({ itemId: id, field, allow }).catch(() => NO_ANSWER);
    busy.current = false;
    setAsked(null);
    setResult(answer);
    if (answer.kind === 'saved') {
      setStored(answer.allowed);
    } else if (answer.kind === 'signed_out') {
      router.refresh();
    }
  };
  const isAllowed = (field: ContextField): boolean =>
    asked?.field === field ? asked.allow : stored.includes(field);
  const reload = (): void => {
    setResult(null);
    router.refresh();
  };
  return { isAllowed, saving: asked !== null, result, change, reload };
}
