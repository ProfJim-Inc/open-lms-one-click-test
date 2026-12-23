import { useEffect, useRef, useState } from 'react';

export interface SearchValueOptions {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  debounceMs?: number;
}

export interface SearchValue {
  text: string;
  /** Updates the input now; reports to onChange after the debounce. */
  type: (next: string) => void;
  /** Updates the input and reports to onChange at once. */
  commit: (next: string) => void;
}

/**
 * The input always renders local text, so a lagging or debounced controlled
 * value never rewrites the DOM value and the caret stays put.
 */
export function useSearchValue(options: SearchValueOptions): SearchValue {
  const { value, defaultValue = '', onChange, debounceMs = 0 } = options;
  const [text, setText] = useState(value ?? defaultValue);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(onChange);

  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);
  useEffect(() => {
    if (value !== undefined) {
      setText(value);
    }
  }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const commit = (next: string): void => {
    clearTimeout(timer.current);
    setText(next);
    latest.current?.(next);
  };
  const type = (next: string): void => {
    if (debounceMs <= 0) {
      return commit(next);
    }
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current?.(next), debounceMs);
  };
  return { text, type, commit };
}
