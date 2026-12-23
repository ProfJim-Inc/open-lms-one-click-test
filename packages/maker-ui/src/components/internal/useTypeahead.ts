import { useEffect, useRef } from 'react';

/** Typed characters gather into one query until the user pauses. */
export const TYPEAHEAD_RESET_MS = 500;

export interface Typeahead {
  /** Adds a character and returns the query so far. */
  push: (char: string) => string;
  /** True while a query is being typed (Space then extends it). */
  typing: () => boolean;
}

/** Collects typeahead characters, cleared after a pause. */
export function useTypeahead(): Typeahead {
  const buffer = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const push = (char: string): string => {
    clearTimeout(timer.current);
    buffer.current += char;
    timer.current = setTimeout(() => {
      buffer.current = '';
    }, TYPEAHEAD_RESET_MS);
    return buffer.current;
  };
  return { push, typing: () => buffer.current.length > 0 };
}

/** True for a key that types a character (not Space, which activates the item). */
export function isTypeaheadKey(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): boolean {
  return (
    event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey
  );
}
