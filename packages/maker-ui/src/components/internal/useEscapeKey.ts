import { useEffect, useRef } from 'react';

export interface EscapeKeyOptions {
  active: boolean;
  onEscape: (event: KeyboardEvent) => void;
  /** Answers only while this returns true (the top layer); defaults to always. */
  when?: () => boolean;
  /** Listen in the capture phase so this handler runs before layers below it. */
  capture?: boolean;
}

/** Calls `onEscape` on Escape anywhere in the document while active. */
export function useEscapeKey({ active, onEscape, when, capture = false }: EscapeKeyOptions): void {
  const handler = useRef(onEscape);
  handler.current = onEscape;
  const gate = useRef(when);
  gate.current = when;
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented && (gate.current?.() ?? true)) {
        handler.current(event);
      }
    };
    document.addEventListener('keydown', onKeyDown, capture);
    return () => document.removeEventListener('keydown', onKeyDown, capture);
  }, [active, capture]);
}
