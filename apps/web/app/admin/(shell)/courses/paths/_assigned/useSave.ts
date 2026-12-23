'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

const NO_ANSWER = { kind: 'unreachable' } as const;
type NoAnswer = typeof NO_ANSWER;

export interface Save<Result> {
  saving: boolean;
  /** Why the last one failed. */
  failed: Result | NoAnswer | null;
  save: () => Promise<void>;
  /** For closing without a yes. */
  leave: () => void;
  clear: () => void;
}

/**
 * Sends one save at a time. `worked` says whether an answer is a yes, and tells the page. A save
 * that got no answer may be stored all the same, so leaving after one reads the page again.
 */
export function useSave<Result extends { kind: string }>(
  send: () => Promise<Result>,
  worked: (result: Result | NoAnswer) => boolean,
): Save<Result> {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<Result | NoAnswer | null>(null);
  const sending = useRef(false);
  const unsure = useRef(false);
  const save = async (): Promise<void> => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setSaving(true);
    setFailed(null);
    const result = await send().catch(() => NO_ANSWER);
    sending.current = false;
    setSaving(false);
    if (worked(result)) {
      router.refresh();
      return;
    }
    unsure.current ||= result.kind === 'unreachable';
    setFailed(result);
  };
  const leave = (): void => {
    if (unsure.current) {
      router.refresh();
    }
  };
  return { saving, failed, save, leave, clear: () => setFailed(null) };
}
