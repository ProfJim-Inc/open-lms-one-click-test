import { useEffect, useRef, useState } from 'react';
import { writeClipboard } from './writeClipboard';

export const COPIED_MS = 2000;

interface CopyOptions {
  onCopied?: () => void;
  onError?: (error: unknown) => void;
  /** How long `copied` stays true; defaults to COPIED_MS. */
  copiedFor?: number;
}

/** Writes text to the clipboard; `copied` stays true for `copiedFor` ms after a success. */
export function useCopy({ onCopied, onError, copiedFor = COPIED_MS }: CopyOptions) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (text: string) => {
    try {
      await writeClipboard(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), copiedFor);
      onCopied?.();
    } catch (error) {
      onError?.(error);
    }
  };
  return { copied, copy };
}
